import mongoose from "mongoose";
import MeetingModel from "../models/meeting.model.js";
import ProjectModel from "../models/project.model.js";
import TeamModel from "../models/team.model.js";
import UserModel from "../models/user.model.js";
import config from "../config/config.js";
import { createAndEmitNotifications } from "../services/notification.service.js";
import {
  createMeetEvent,
  updateCalendarEvent,
  removeCalendarEventMeetLink,
  deleteCalendarEvent,
  isInvalidGrantError,
  isGoogleNotFoundError,
} from "../services/google-calendar.service.js";
import { decryptToken } from "../utils/tokenCrypto.util.js";
import { isUserAuthorizedForProject } from "../socket/socket.handlers.js";
import {
  createActiveCall,
  DIRECT_CALL_TIMEOUT_MS,
  isUserConnectedToSocket,
} from "../services/directCall.service.js";
import { SOCKET_EVENTS, ROOMS } from "../socket/socket.events.js";
import { emitToUser, getIO } from "../socket/socket.service.js";

const MAX_ATTENDEES = 100;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;
const DEFAULT_TIMEZONE = "Asia/Kolkata";

const normalizeMeetingTimezone = (value) => {
  if (typeof value !== "string") return DEFAULT_TIMEZONE;
  const trimmed = value.trim();
  if (!trimmed) return DEFAULT_TIMEZONE;
  const match = trimmed.match(/^(.*?)\s*\((?:GMT|UTC)[^)]*\)\s*$/i);
  const candidate = (match && match[1] ? match[1] : trimmed).trim();
  if (!candidate) return DEFAULT_TIMEZONE;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: candidate });
    return candidate;
  } catch {
    return DEFAULT_TIMEZONE;
  }
};

const extractProjectMemberIds = (project) => {
  const memberSet = new Set();
  if (!project) return memberSet;
  if (project.owner) memberSet.add(String(project.owner));
  if (project.manager) memberSet.add(String(project.manager));
  if (project.createdBy) memberSet.add(String(project.createdBy));
  if (Array.isArray(project.members)) {
    project.members.forEach((m) => {
      const uid = m?.user?._id || m?.user || m?._id || m;
      if (uid) memberSet.add(String(uid));
    });
  }
  return memberSet;
};

const clearRevokedCalendarToken = async (userId) => {
  if (!userId) return;
  try {
    await UserModel.findByIdAndUpdate(userId, {
      $set: { googleRefreshToken: "" },
    });
  } catch {
    // Non-fatal cleanup
  }
};

const loadCreatorRefreshToken = async (userId) => {
  const creatorDoc = await UserModel.findById(userId)
    .select("googleRefreshToken")
    .lean();
  const userToken = decryptToken(creatorDoc?.googleRefreshToken || "");
  if (userToken) {
    return { token: userToken, isUserToken: true };
  }
  const fallback = String(config.GOOGLE_CALENDAR_REFRESH_TOKEN || "").trim();
  return { token: fallback, isUserToken: false };
};

const sendCalendarError = async (res, err, tokenOwnerId, isUserToken) => {
  if (err?.code === "CALENDAR_NOT_CONNECTED" || err?.isInvalidGrant || isInvalidGrantError(err)) {
    if (isUserToken && tokenOwnerId) {
      await clearRevokedCalendarToken(tokenOwnerId);
    }
    return res.status(403).json({
      success: false,
      code: "CALENDAR_NOT_CONNECTED",
      message:
        "Google Calendar is not connected or your access expired. Please reconnect in Settings.",
    });
  }

  return res.status(err?.statusCode || 502).json({
    success: false,
    code: "GOOGLE_API_ERROR",
    message:
      err?.code === "GOOGLE_API_ERROR"
        ? err.message
        : "Google Calendar request failed. Please try again.",
  });
};

const emitMeetingEvent = (req, recipientIds, eventName, payload) => {
  const io = req.app?.get("io") || getIO();
  if (io) {
    recipientIds.forEach((uid) => {
      io.to(ROOMS.user(uid)).emit(eventName, payload);
    });
  } else {
    recipientIds.forEach((uid) => {
      emitToUser(uid, eventName, payload);
    });
  }
};

const areUsersInSameTeamOrProject = async (callerId, calleeId) => {
  const sharedProject = await ProjectModel.findOne({
    $and: [
      {
        $or: [
          { owner: callerId },
          { manager: callerId },
          { createdBy: callerId },
          { "members.user": callerId },
          { members: callerId },
        ],
      },
      {
        $or: [
          { owner: calleeId },
          { manager: calleeId },
          { createdBy: calleeId },
          { "members.user": calleeId },
          { members: calleeId },
        ],
      },
    ],
  })
    .select("_id")
    .lean();

  if (sharedProject) return true;

  const sharedTeam = await TeamModel.findOne({
    $and: [
      { $or: [{ members: callerId }, { "members.user": callerId }] },
      { $or: [{ members: calleeId }, { "members.user": calleeId }] },
    ],
  })
    .select("_id")
    .lean();

  return Boolean(sharedTeam);
};

/**
 * GET /api/meetings
 * Returns meetings where logged-in user is creator, attendee, or workspace-wide member.
 * Optional query filters: ?projectId=...&start=YYYY-MM-DD&end=YYYY-MM-DD
 */
export const getMeetings = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { start, end, projectId } = req.query || {};

    let query;
    if (projectId) {
      if (!mongoose.Types.ObjectId.isValid(projectId)) {
        return res.status(400).json({
          success: false,
          code: "VALIDATION_ERROR",
          message: "Invalid projectId.",
        });
      }
      const project = await ProjectModel.findById(projectId)
        .select("owner manager createdBy members")
        .lean();
      if (!project) {
        return res.status(404).json({
          success: false,
          code: "NOT_FOUND",
          message: "Project not found.",
        });
      }
      if (!isUserAuthorizedForProject(project, req.user)) {
        return res.status(403).json({
          success: false,
          code: "FORBIDDEN",
          message: "You do not have access to meetings in this project.",
        });
      }
      query = { projectId: project._id };
    } else {
      query = {
        $or: [
          { createdBy: userId },
          { attendees: userId },
          { notifyAllMembers: true },
        ],
      };
    }

    if (start || end) {
      query.date = {};
      if (typeof start === "string" && DATE_RE.test(start)) {
        query.date.$gte = start;
      }
      if (typeof end === "string" && DATE_RE.test(end)) {
        query.date.$lte = end;
      }
      if (Object.keys(query.date).length === 0) {
        delete query.date;
      }
    }

    const meetings = await MeetingModel.find(query)
      .populate("createdBy", "name email avatar")
      .populate("attendees", "name email avatar")
      .populate("projectId", "name key color themeColor")
      .sort({ date: 1, startTime: 1 })
      .lean();

    // Lazily mark past scheduled meetings as completed in MongoDB
    const now = new Date();
    const expiredIds = [];
    const serialized = meetings.map((m) => {
      const tz = normalizeMeetingTimezone(m.timezone);
      const isPast = (() => {
        if (!m.date || !m.endTime) return false;
        try {
          const fmt = new Intl.DateTimeFormat("en-CA", {
            timeZone: tz,
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
          });
          const parts = Object.fromEntries(
            fmt.formatToParts(now).map((p) => [p.type, p.value])
          );
          const nowDate = `${parts.year}-${parts.month}-${parts.day}`;
          const nowHour = parts.hour === "24" ? "00" : parts.hour;
          const nowTime = `${nowHour}:${parts.minute}`;
          return m.date < nowDate || (m.date === nowDate && m.endTime <= nowTime);
        } catch {
          return false;
        }
      })();

      if (m.status === "scheduled" && isPast) {
        expiredIds.push(m._id);
        return { ...m, status: "completed", isExpired: true, id: m._id };
      }

      return {
        ...m,
        isExpired: m.status === "completed" || m.status === "cancelled" || isPast,
        id: m._id,
      };
    });

    if (expiredIds.length > 0) {
      const expiredMeetings = meetings.filter((m) =>
        expiredIds.some((id) => String(id) === String(m._id))
      );

      MeetingModel.updateMany(
        { _id: { $in: expiredIds }, status: "scheduled" },
        { $set: { status: "completed" } }
      ).catch(() => {});

      // Non-blocking cleanup: remove Join with Google Meet button from expired Calendar events
      (async () => {
        for (const m of expiredMeetings) {
          if (!m.googleEventId) continue;
          const creatorId = m.createdBy?._id || m.createdBy;
          if (!creatorId) continue;
          try {
            const owner = await UserModel.findById(creatorId)
              .select("+googleRefreshToken")
              .lean();
            if (!owner?.googleRefreshToken) continue;
            const refreshToken = decryptToken(owner.googleRefreshToken);
            if (!refreshToken) continue;
            const endedDesc = m.description
              ? `${m.description}\n\n[This meeting has ended.]`
              : "This meeting has ended.";
            await removeCalendarEventMeetLink({
              googleEventId: m.googleEventId,
              description: endedDesc,
              refreshToken,
            });
          } catch {
            // Non-blocking: never fail GET /meetings if Google Calendar patch fails
          }
        }
      })();
    }

    return res.status(200).json({
      success: true,
      meetings: serialized,
      data: serialized,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /api/meetings
 * Creates Google Meet event FIRST, persists Meeting in MongoDB (with rollback on DB failure),
 * creates in-app notifications, and broadcasts real-time Socket.IO events.
 */
export const createMeeting = async (req, res, next) => {
  try {
    const {
      title,
      description = "",
      projectId = null,
      taskId = null,
      date,
      startTime,
      endTime,
      timezone = DEFAULT_TIMEZONE,
      attendeeIds = [],
      notifyAllMembers = true,
    } = req.body || {};

    const normalizedTimezone = normalizeMeetingTimezone(timezone);

    if (!title || !String(title).trim()) {
      return res.status(400).json({
        success: false,
        code: "VALIDATION_ERROR",
        message: "Meeting title is required.",
      });
    }
    if (!date || !DATE_RE.test(String(date).trim())) {
      return res.status(400).json({
        success: false,
        code: "VALIDATION_ERROR",
        message: "Valid date (YYYY-MM-DD) is required.",
      });
    }
    if (!startTime || !endTime || !TIME_RE.test(startTime) || !TIME_RE.test(endTime)) {
      return res.status(400).json({
        success: false,
        code: "VALIDATION_ERROR",
        message: "Valid startTime and endTime (HH:mm) are required.",
      });
    }
    if (endTime <= startTime) {
      return res.status(400).json({
        success: false,
        code: "VALIDATION_ERROR",
        message: "End time must be after start time.",
      });
    }

    const creatorId = req.user._id;
    let validProjectId = null;
    let validTaskId = null;
    let projectMemberSet = null;

    if (taskId) {
      if (!mongoose.Types.ObjectId.isValid(taskId)) {
        return res.status(400).json({
          success: false,
          code: "VALIDATION_ERROR",
          message: "Invalid taskId.",
        });
      }
      validTaskId = taskId;
    }

    if (projectId) {
      if (!mongoose.Types.ObjectId.isValid(projectId)) {
        return res.status(400).json({
          success: false,
          code: "VALIDATION_ERROR",
          message: "Invalid projectId.",
        });
      }
      const project = await ProjectModel.findById(projectId)
        .select("owner manager createdBy members")
        .lean();
      if (!project) {
        return res.status(404).json({
          success: false,
          code: "NOT_FOUND",
          message: "Selected project not found.",
        });
      }
      if (!isUserAuthorizedForProject(project, req.user)) {
        return res.status(403).json({
          success: false,
          code: "FORBIDDEN",
          message: "You must be a member of this project to schedule a meeting.",
        });
      }
      validProjectId = project._id;
      projectMemberSet = extractProjectMemberIds(project);
    }

    // 1. Resolve, authorize, and cap target recipients
    let recipients = [];
    if (notifyAllMembers) {
      if (validProjectId && projectMemberSet && projectMemberSet.size > 0) {
        const ids = Array.from(new Set([...projectMemberSet, String(creatorId)]));
        recipients = await UserModel.find({
          _id: { $in: ids },
          isActive: { $ne: false },
        }).select("_id email name");
      } else {
        recipients = await UserModel.find({ isActive: { $ne: false } })
          .limit(MAX_ATTENDEES)
          .select("_id email name");
      }
    } else {
      const requestedIds = Array.isArray(attendeeIds)
        ? attendeeIds.filter((id) => mongoose.Types.ObjectId.isValid(id)).map(String)
        : [];
      if (projectMemberSet) {
        const invalidMember = requestedIds.find((id) => !projectMemberSet.has(id));
        if (invalidMember) {
          return res.status(400).json({
            success: false,
            code: "VALIDATION_ERROR",
            message: "All attendees must be valid members of the selected project.",
          });
        }
      }
      const uniqueIds = Array.from(new Set([...requestedIds, String(creatorId)]));
      recipients = await UserModel.find({
        _id: { $in: uniqueIds },
        isActive: { $ne: false },
      }).select("_id email name");
    }

    if (recipients.length > MAX_ATTENDEES) {
      return res.status(400).json({
        success: false,
        code: "VALIDATION_ERROR",
        message: `A meeting cannot have more than ${MAX_ATTENDEES} attendees.`,
      });
    }

    // Deduplicate attendee emails before sending to Google Calendar
    const seenEmails = new Set();
    const attendeeEmails = [];
    for (const u of recipients) {
      const email = String(u?.email || "").trim().toLowerCase();
      if (!email || seenEmails.has(email)) continue;
      seenEmails.add(email);
      attendeeEmails.push({ email });
    }

    // 2. Load per-user Google refresh token
    const { token: effectiveRefreshToken, isUserToken } =
      await loadCreatorRefreshToken(creatorId);

    if (!req.googleCalendarService && !effectiveRefreshToken) {
      return res.status(403).json({
        success: false,
        code: "CALENDAR_NOT_CONNECTED",
        message:
          "Google Calendar is not connected. Please connect it in Settings to create meetings.",
      });
    }

    const calendarService = req.googleCalendarService || {
      createMeetEvent,
      deleteCalendarEvent,
    };

    // 3. Create Google Calendar event FIRST
    let meetLink = null;
    let googleEventId = null;
    try {
      const gEvent = await calendarService.createMeetEvent({
        summary: String(title).trim(),
        description: String(description || "").trim(),
        startDateTime: `${date}T${startTime}:00`,
        endDateTime: `${date}T${endTime}:00`,
        timeZone: normalizedTimezone,
        attendees: attendeeEmails,
        sendUpdates: "all",
        refreshToken: effectiveRefreshToken || null,
      });
      meetLink = gEvent.hangoutLink;
      googleEventId = gEvent.id;
    } catch (calErr) {
      return sendCalendarError(res, calErr, creatorId, isUserToken);
    }

    // 4. Persist Meeting in MongoDB (rollback Google event if DB write fails)
    let meeting;
    try {
      meeting = await MeetingModel.create({
        title: String(title).trim(),
        description: String(description || "").trim(),
        projectId: validProjectId,
        taskId: validTaskId,
        status: "scheduled",
        date: String(date).trim(),
        startTime,
        endTime,
        timezone: normalizedTimezone,
        meetLink,
        googleEventId,
        createdBy: creatorId,
        attendees: recipients.map((u) => u._id),
        notifyAllMembers: Boolean(notifyAllMembers && !validProjectId),
      });
    } catch (dbErr) {
      if (googleEventId && typeof calendarService.deleteCalendarEvent === "function") {
        try {
          await calendarService.deleteCalendarEvent(
            googleEventId,
            effectiveRefreshToken || null
          );
        } catch {
          // Best-effort rollback
        }
      }
      return next(dbErr);
    }

    const populatedMeeting = await MeetingModel.findById(meeting._id)
      .populate("createdBy", "name email avatar")
      .populate("attendees", "name email avatar")
      .populate("projectId", "name key color themeColor")
      .lean();

    const serializedMeeting = {
      ...populatedMeeting,
      id: populatedMeeting._id,
    };

    // 5. Create In-App Notifications & emit notification:new
    const notifPayloads = recipients
      .filter((u) => String(u._id) !== String(creatorId))
      .map((u) => ({
        recipient: u._id,
        sender: creatorId,
        type: "meeting_invite",
        title: `New Meeting: ${serializedMeeting.title}`,
        message: `${req.user.name || "A teammate"} scheduled a Google Meet on ${date} (${startTime}–${endTime}).`,
        link: "/timeline",
        relatedProject: validProjectId || undefined,
        entityType: "meeting",
        entityId: meeting._id,
        metadata: {
          meetingId: meeting._id,
          meetLink,
          date,
          startTime,
          endTime,
        },
      }));

    if (notifPayloads.length > 0) {
      await createAndEmitNotifications(notifPayloads);
    }

    // 6. Real-Time Broadcast meeting:created via Socket.IO
    emitMeetingEvent(
      req,
      recipients.map((u) => u._id),
      SOCKET_EVENTS.MEETING_CREATED,
      serializedMeeting
    );

    return res.status(201).json({
      success: true,
      meeting: serializedMeeting,
      data: serializedMeeting,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * PATCH /api/meetings/:id
 * Updates a meeting (creator or admin only) and syncs changes to Google Calendar.
 */
export const updateMeeting = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        code: "VALIDATION_ERROR",
        message: "Invalid meeting ID.",
      });
    }

    const meeting = await MeetingModel.findById(id);
    if (!meeting) {
      return res.status(404).json({
        success: false,
        code: "NOT_FOUND",
        message: "Meeting not found.",
      });
    }

    const isCreator = String(meeting.createdBy) === String(req.user._id);
    const isAdmin = String(req.user.role || "").toLowerCase() === "admin";
    if (!isCreator && !isAdmin) {
      return res.status(403).json({
        success: false,
        code: "FORBIDDEN",
        message: "Only the meeting creator or an admin can update this meeting.",
      });
    }

    const {
      title = meeting.title,
      description = meeting.description,
      date = meeting.date,
      startTime = meeting.startTime,
      endTime = meeting.endTime,
      timezone = meeting.timezone || DEFAULT_TIMEZONE,
      status = meeting.status || "scheduled",
    } = req.body || {};

    const normalizedTimezone = normalizeMeetingTimezone(timezone);

    if (!title || !String(title).trim()) {
      return res.status(400).json({
        success: false,
        code: "VALIDATION_ERROR",
        message: "Meeting title is required.",
      });
    }
    if (!date || !DATE_RE.test(String(date).trim())) {
      return res.status(400).json({
        success: false,
        code: "VALIDATION_ERROR",
        message: "Valid date (YYYY-MM-DD) is required.",
      });
    }
    if (!startTime || !endTime || !TIME_RE.test(startTime) || !TIME_RE.test(endTime)) {
      return res.status(400).json({
        success: false,
        code: "VALIDATION_ERROR",
        message: "Valid startTime and endTime (HH:mm) are required.",
      });
    }
    if (endTime <= startTime) {
      return res.status(400).json({
        success: false,
        code: "VALIDATION_ERROR",
        message: "End time must be after start time.",
      });
    }
    if (!["scheduled", "cancelled", "completed"].includes(status)) {
      return res.status(400).json({
        success: false,
        code: "VALIDATION_ERROR",
        message: "Invalid meeting status.",
      });
    }

    const nextTitle = String(title).trim();
    const nextDescription = String(description || "").trim();
    const nextDate = String(date).trim();

    if (meeting.googleEventId) {
      const { token: effectiveRefreshToken, isUserToken } =
        await loadCreatorRefreshToken(meeting.createdBy);
      const calendarService = req.googleCalendarService || { updateCalendarEvent };

      if (effectiveRefreshToken || req.googleCalendarService) {
        try {
          await calendarService.updateCalendarEvent({
            googleEventId: meeting.googleEventId,
            summary: nextTitle,
            description: nextDescription,
            startDateTime: `${nextDate}T${startTime}:00`,
            endDateTime: `${nextDate}T${endTime}:00`,
            timeZone: normalizedTimezone,
            sendUpdates: "all",
            refreshToken: effectiveRefreshToken || null,
          });
        } catch (calErr) {
          if (!isGoogleNotFoundError(calErr)) {
            return sendCalendarError(res, calErr, meeting.createdBy, isUserToken);
          }
        }
      }
    }

    const prevTitle = meeting.title;
    const prevDescription = meeting.description || "";
    const prevDate = meeting.date;
    const prevStartTime = meeting.startTime;
    const prevEndTime = meeting.endTime;
    const prevStatus = meeting.status || "scheduled";

    meeting.title = nextTitle;
    meeting.description = nextDescription;
    meeting.date = nextDate;
    meeting.startTime = startTime;
    meeting.endTime = endTime;
    meeting.timezone = normalizedTimezone;
    meeting.status = status;
    await meeting.save();

    const populatedMeeting = await MeetingModel.findById(meeting._id)
      .populate("createdBy", "name email avatar")
      .populate("attendees", "name email avatar")
      .populate("projectId", "name key color themeColor")
      .lean();

    const serializedMeeting = {
      ...populatedMeeting,
      id: populatedMeeting._id,
    };

    const recipientIds = Array.from(
      new Set([
        String(meeting.createdBy),
        ...(meeting.attendees || []).map((a) => String(a)),
      ])
    );

    // Emit detailed update notification to teammates (excluding actor)
    const changes = [];
    if (nextTitle !== prevTitle) {
      changes.push(`renamed from "${prevTitle}" to "${nextTitle}"`);
    }
    if (
      nextDate !== prevDate ||
      startTime !== prevStartTime ||
      endTime !== prevEndTime
    ) {
      changes.push(
        `rescheduled to ${nextDate} (${startTime}–${endTime})`
      );
    }
    if (status !== prevStatus) {
      changes.push(`status changed to ${status}`);
    }
    if (nextDescription !== prevDescription) {
      changes.push("description updated");
    }

    if (changes.length > 0) {
      const actorName = req.user.name || "A teammate";
      const notifPayloads = recipientIds
        .filter((uid) => uid !== String(req.user._id))
        .map((uid) => ({
          recipient: uid,
          sender: req.user._id,
          type: "meeting_invite",
          title: nextTitle,
          message: `${actorName} updated the meeting: ${changes.join(" · ")}.`,
          link: "/timeline",
          relatedProject: meeting.projectId || undefined,
          entityType: "meeting",
          entityId: meeting._id,
          metadata: {
            meetingId: meeting._id,
            meetLink: meeting.meetLink,
            date: nextDate,
            startTime,
            endTime,
            changes,
          },
        }));

      if (notifPayloads.length > 0) {
        createAndEmitNotifications(notifPayloads).catch(() => {});
      }
    }

    emitMeetingEvent(req, recipientIds, SOCKET_EVENTS.MEETING_UPDATED, serializedMeeting);

    return res.status(200).json({
      success: true,
      meeting: serializedMeeting,
      data: serializedMeeting,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * DELETE /api/meetings/:id
 * Deletes a meeting (creator or admin only), removes Google Calendar event first
 * (handling 404/410 gracefully), then removes DB record and emits meeting:deleted.
 */
export const deleteMeeting = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        code: "VALIDATION_ERROR",
        message: "Invalid meeting ID.",
      });
    }

    const meeting = await MeetingModel.findById(id);
    if (!meeting) {
      return res.status(404).json({
        success: false,
        code: "NOT_FOUND",
        message: "Meeting not found.",
      });
    }

    const isCreator = String(meeting.createdBy) === String(req.user._id);
    const isAdmin = String(req.user.role || "").toLowerCase() === "admin";
    if (!isCreator && !isAdmin) {
      return res.status(403).json({
        success: false,
        code: "FORBIDDEN",
        message: "Only the meeting creator or an admin can delete this meeting.",
      });
    }

    const calendarService = req.googleCalendarService || { deleteCalendarEvent };
    if (meeting.googleEventId) {
      const { token: effectiveRefreshToken, isUserToken } =
        await loadCreatorRefreshToken(meeting.createdBy);
      if (effectiveRefreshToken || req.googleCalendarService) {
        try {
          await calendarService.deleteCalendarEvent(
            meeting.googleEventId,
            effectiveRefreshToken || null
          );
        } catch (calErr) {
          if (!isGoogleNotFoundError(calErr)) {
            if (isInvalidGrantError(calErr) || calErr?.isInvalidGrant) {
              if (isUserToken) await clearRevokedCalendarToken(meeting.createdBy);
            } else {
              return sendCalendarError(res, calErr, meeting.createdBy, isUserToken);
            }
          }
        }
      }
    }

    const attendeeIds = Array.from(
      new Set([
        String(meeting.createdBy),
        ...(meeting.attendees || []).map((a) => String(a)),
      ])
    );

    await MeetingModel.deleteOne({ _id: meeting._id });
    emitMeetingEvent(req, attendeeIds, SOCKET_EVENTS.MEETING_DELETED, String(meeting._id));

    return res.status(200).json({
      success: true,
      message: "Meeting deleted successfully.",
      id: String(meeting._id),
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /api/meetings/direct-call
 * Initiates a 1:1 instant Google Meet call between two teammates in the same project/team.
 * Uses sendUpdates: "none" with no attendees, and emits `incoming-call` ONLY to the callee.
 */
export const startDirectCall = async (req, res, next) => {
  try {
    const callerId = String(req.user._id);
    const { calleeId } = req.body || {};

    if (!calleeId || !mongoose.Types.ObjectId.isValid(calleeId)) {
      return res.status(400).json({
        success: false,
        code: "VALIDATION_ERROR",
        message: "Valid calleeId is required.",
      });
    }
    if (String(calleeId) === callerId) {
      return res.status(400).json({
        success: false,
        code: "VALIDATION_ERROR",
        message: "You cannot call yourself.",
      });
    }

    const callee = await UserModel.findById(calleeId)
      .select("_id name email avatar isActive approvalStatus")
      .lean();
    if (!callee || !callee.isActive || callee.approvalStatus !== "approved") {
      return res.status(404).json({
        success: false,
        code: "NOT_FOUND",
        message: "User not found or unavailable.",
      });
    }

    const isAdmin = String(req.user.role || "").toLowerCase() === "admin";
    const sameTeam = isAdmin || (await areUsersInSameTeamOrProject(callerId, calleeId));
    if (!sameTeam) {
      return res.status(403).json({
        success: false,
        code: "FORBIDDEN",
        message: "You can only call users in your team or project.",
      });
    }

    const io = req.app?.get("io") || getIO();
    if (!req.skipPresenceCheck && !isUserConnectedToSocket(io, calleeId)) {
      return res.status(200).json({
        success: false,
        code: "CALLEE_OFFLINE",
        message: `${callee.name} is currently offline.`,
      });
    }

    const { token: effectiveRefreshToken, isUserToken } =
      await loadCreatorRefreshToken(callerId);
    if (!req.googleCalendarService && !effectiveRefreshToken) {
      return res.status(403).json({
        success: false,
        code: "CALENDAR_NOT_CONNECTED",
        message: "Connect your Google Calendar in Settings to start a call.",
      });
    }

    const now = new Date();
    const later = new Date(now.getTime() + 30 * 60 * 1000);
    const calendarService = req.googleCalendarService || { createMeetEvent };

    let meetLink = null;
    try {
      const gEvent = await calendarService.createMeetEvent({
        summary: `Direct Call: ${req.user.name || "Teammate"} & ${callee.name}`,
        description: "Instant 1:1 Google Meet call started from ZYRA.",
        startDateTime: now.toISOString(),
        endDateTime: later.toISOString(),
        timeZone: "Asia/Kolkata",
        attendees: [],
        sendUpdates: "none",
        refreshToken: effectiveRefreshToken || null,
      });
      meetLink = gEvent.hangoutLink;
    } catch (calErr) {
      return sendCalendarError(res, calErr, callerId, isUserToken);
    }

    const activeCall = createActiveCall({
      callerId,
      calleeId: String(calleeId),
      meetLink,
      io,
      timeoutMs: DIRECT_CALL_TIMEOUT_MS,
    });

    if (io) {
      io.to(ROOMS.user(calleeId)).emit(SOCKET_EVENTS.CALL_INCOMING, {
        callId: activeCall.callId,
        callerId,
        callerName: req.user.name || "Teammate",
        callerAvatar: req.user.avatar || "",
        meetLink,
        timeoutMs: DIRECT_CALL_TIMEOUT_MS,
      });
    }

    return res.status(201).json({
      success: true,
      callId: activeCall.callId,
      meetLink,
      timeoutMs: DIRECT_CALL_TIMEOUT_MS,
    });
  } catch (err) {
    return next(err);
  }
};
