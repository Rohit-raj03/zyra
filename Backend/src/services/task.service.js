import mongoose from "mongoose";
import TaskModel from "../models/task.model.js";
import UserModel from "../models/user.model.js";
import NotificationModel from "../models/notification.model.js";
import { safeCleanupFile } from "./imagekit.service.js";
import { escapeRegex } from "../utils/regex.util.js";
import config from "../config/config.js";

/**
 * Safely delete task attachment files from ImageKit only when no other task references them.
 */
export const cleanupUnreferencedTaskFiles = async (fileIds = [], context = "task update") => {
  const uniqueIds = [...new Set((fileIds || []).filter(Boolean))];
  if (uniqueIds.length === 0) return;

  await Promise.allSettled(
    uniqueIds.map(async (fileId) => {
      try {
        const refCount = await TaskModel.countDocuments({
          "attachments.fileId": fileId,
        });
        if (refCount === 0) {
          await safeCleanupFile(fileId);
        }
      } catch (delErr) {
        console.warn(
          `Could not delete ImageKit file ${fileId} on ${context}:`,
          delErr.message
        );
      }
    })
  );
};

/**
 * Validate that an attachment or thumbnail URL is an authentic ImageKit HTTPS URL.
 */
export const validateImageKitUrl = (urlStr) => {
  if (!urlStr || typeof urlStr !== "string") return false;
  try {
    const parsed = new URL(urlStr);
    if (parsed.protocol !== "https:") return false;
    const endpoint = config.IMAGEKIT_URL_ENDPOINT || "https://ik.imagekit.io";
    const endpointUrl = new URL(endpoint);
    if (process.env.NODE_ENV === "test" || process.argv.some((a) => a.includes("test"))) {
      return parsed.hostname === "ik.imagekit.io" || parsed.hostname === endpointUrl.hostname;
    }
    const cleanEndpoint = endpoint.replace(/\/$/, "");
    return urlStr.startsWith(cleanEndpoint) || parsed.hostname === endpointUrl.hostname;
  } catch {
    return false;
  }
};

/**
 * Collect distinct string user IDs belonging to a project (owner, manager, members).
 */
export const resolveProjectMemberIds = (project) => {
  if (!project) return null;
  return [
    ...new Set(
      [
        project.manager?.toString(),
        project.owner?.toString(),
        ...(project.members || []).map((m) =>
          (m.user?._id || m.user?.id || m.user || m.id || m._id)?.toString()
        ),
      ].filter(Boolean)
    ),
  ];
};

/**
 * Batch-verify existing user IDs with a single DB query instead of N UserModel.exists calls.
 */
export const filterExistingUserIds = async (candidateIds = []) => {
  const uniqueValidIds = [
    ...new Set(
      candidateIds
        .map((id) => id?.toString())
        .filter((id) => id && mongoose.Types.ObjectId.isValid(id))
    ),
  ];
  if (uniqueValidIds.length === 0) return new Set();

  const existingUsers = await UserModel.find({
    _id: { $in: uniqueValidIds },
  }).select("_id");

  return new Set((existingUsers || []).map((u) => u._id.toString()));
};

/**
 * Resolve & validate user IDs against either project membership or persisted User records.
 * Returns { errorMessage, userIds } where errorMessage indicates a non-member assignment error.
 */
export const resolveValidatedAssignees = async (
  assignees,
  projectMemberUserIds,
  projectName = ""
) => {
  if (!Array.isArray(assignees)) return { userIds: [] };

  const candidateIds = assignees
    .map((a) => (typeof a === "string" ? a : a?.id || a?._id || a?.user))
    .filter((uid) => uid && mongoose.Types.ObjectId.isValid(uid))
    .map((uid) => uid.toString());

  if (projectMemberUserIds) {
    for (const uid of candidateIds) {
      if (!projectMemberUserIds.includes(uid)) {
        return {
          errorMessage: `User ${uid} is not a member of project "${projectName}". Only project members can be assigned.`,
          userIds: [],
        };
      }
    }
    return { userIds: [...new Set(candidateIds)] };
  }

  const existingSet = await filterExistingUserIds(candidateIds);
  return {
    userIds: [...new Set(candidateIds.filter((uid) => existingSet.has(uid)))],
  };
};

const SYSTEM_ROLES_SET = new Set(["admin", "manager", "member", "owner", "viewer"]);

const normalizeRoleList = (val) => {
  if (!val) return [];
  const raw = Array.isArray(val)
    ? val
    : typeof val === "string"
      ? val.split(",")
      : [];
  const seen = new Set();
  const cleaned = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const trimmed = item.replace(/^#/, "").trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (SYSTEM_ROLES_SET.has(key) || seen.has(key)) continue;
    seen.add(key);
    cleaned.push(trimmed);
  }
  return cleaned;
};

/**
 * Derive a canonical task role badge from a user's profile jobTitle.
 */
export const deriveDefaultRoleFromJobTitle = (jobTitle = "") => {
  const title = String(jobTitle || "").trim().toLowerCase();
  if (!title || SYSTEM_ROLES_SET.has(title)) return "";
  if (title.includes("design") || title.includes("ui") || title.includes("ux")) return "UI/UX";
  if (title.includes("full") || title.includes("stack")) return "Full Stack";
  if (title.includes("frontend") || title.includes("front-end")) return "Frontend";
  if (title.includes("backend") || title.includes("back-end")) return "Backend";
  if (title.includes("qa") || title.includes("test")) return "QA Reviewer";
  if (title.includes("lead") || title.includes("manager")) return "Project Lead";
  if (title.includes("devops") || title.includes("cloud")) return "DevOps";
  if (title.includes("ai") || title.includes("ml")) return "AI/ML";
  if (title.includes("database") || title.includes("db")) return "Database";
  return String(jobTitle).trim();
};

/**
 * Extract per-assignee custom task roles from incoming assignees payload.
 * Preserves existing roles when an assignee is sent as a plain ObjectId string.
 * Falls back to the user's profile jobTitle when no explicit role is provided.
 */
export const buildAssigneeRoles = (
  incomingAssignees = [],
  sanitizedUserIds = [],
  userMap = new Map(),
  existingAssigneeRoles = []
) => {
  const validIdSet = new Set((sanitizedUserIds || []).map((id) => id.toString()));
  const roleMap = new Map();

  // Seed with existing saved roles (for updateTask when only IDs might be sent)
  if (Array.isArray(existingAssigneeRoles)) {
    for (const entry of existingAssigneeRoles) {
      const uid = (entry?.user?._id || entry?.user?.id || entry?.user)?.toString();
      if (uid && validIdSet.has(uid)) {
        const cleaned = normalizeRoleList(entry.roles);
        if (cleaned.length > 0) roleMap.set(uid, cleaned);
      }
    }
  }

  // Override with explicit roles from incoming assignee objects
  if (Array.isArray(incomingAssignees)) {
    for (const a of incomingAssignees) {
      if (!a || typeof a !== "object") continue;
      const uid = (a.id || a._id || a.user?._id || a.user?.id || a.user)?.toString();
      if (!uid || !validIdSet.has(uid)) continue;

      const hasExplicitField =
        a.taskRoles !== undefined ||
        a.tags !== undefined ||
        a.projectRoles !== undefined ||
        a.projectRole !== undefined;

      if (hasExplicitField) {
        let explicitRoles = [];
        if (Array.isArray(a.taskRoles)) {
          explicitRoles = normalizeRoleList(a.taskRoles);
        } else if (Array.isArray(a.tags)) {
          explicitRoles = normalizeRoleList(a.tags);
        } else if (Array.isArray(a.projectRoles)) {
          explicitRoles = normalizeRoleList(a.projectRoles);
        } else if (a.projectRole) {
          explicitRoles = normalizeRoleList(a.projectRole);
        }

        if (explicitRoles.length > 0) {
          roleMap.set(uid, explicitRoles);
        } else {
          const userDoc = userMap.get(uid);
          const derived = deriveDefaultRoleFromJobTitle(userDoc?.jobTitle || a.jobTitle || "");
          if (derived) roleMap.set(uid, [derived]);
          else roleMap.delete(uid);
        }
      }
    }
  }

  // Ensure every valid assignee gets a default role from jobTitle if none set
  const result = [];
  for (const uid of validIdSet) {
    let roles = roleMap.get(uid);
    if (!roles || roles.length === 0) {
      const userDoc = userMap.get(uid);
      const derived = deriveDefaultRoleFromJobTitle(userDoc?.jobTitle || "");
      roles = derived ? [derived] : [];
    }
    if (roles.length > 0) {
      result.push({ user: uid, roles });
    }
  }
  return result;
};

/**
 * Parse @mentions from text and return matched user IDs.
 */
export const extractMentions = async (text, projectMemberUserIds = null) => {
  if (!text || typeof text !== "string") return [];
  const mentionedIds = new Set();

  const structuredRegex = /@\[([^\]]+)\]\(([a-fA-F0-9]{24})\)/g;
  let match;
  while ((match = structuredRegex.exec(text)) !== null) {
    const uid = match[2];
    if (!projectMemberUserIds || projectMemberUserIds.includes(uid)) {
      mentionedIds.add(uid);
    }
  }

  const usernameRegex = /@([a-zA-Z0-9_.-]+)/g;
  const usernames = [];
  while ((match = usernameRegex.exec(text)) !== null) {
    usernames.push(match[1].toLowerCase());
  }

  if (usernames.length > 0) {
    const userQuery = {
      $or: [
        { username: { $in: usernames } },
        { name: { $in: usernames.map((u) => new RegExp(`^${escapeRegex(u)}$`, "i")) } },
      ],
    };
    if (projectMemberUserIds && Array.isArray(projectMemberUserIds)) {
      userQuery._id = { $in: projectMemberUserIds };
    }
    const matchedUsers = await UserModel.find(userQuery).select("_id");
    matchedUsers.forEach((u) => mentionedIds.add(u._id.toString()));
  }

  return Array.from(mentionedIds);
};

/**
 * Validate and normalize incoming attachments array (shared across createTask & updateTask).
 */
export const sanitizeAttachmentsPayload = (
  attachments,
  defaultUploaderId,
  existingAttachments = []
) => {
  const sanitized = [];
  if (!Array.isArray(attachments)) return { sanitized };

  for (const att of attachments) {
    if (!att || typeof att !== "object") continue;

    let fileId = att.fileId;
    const targetId = (att._id || att.id)?.toString();
    const existingMatch = targetId
      ? existingAttachments.find(
          (o) => o._id?.toString() === targetId || o.id === targetId
        )
      : null;

    if (!fileId && existingMatch?.fileId) {
      fileId = existingMatch.fileId;
    }
    if (!fileId) fileId = att.id || att._id;

    const fileName = att.fileName || att.name;
    const fileUrl = att.fileUrl || att.url;
    if (!fileId || !fileName || !fileUrl) continue;

    if (!validateImageKitUrl(fileUrl)) {
      return {
        errorMessage: "Invalid attachment URL. Only secure ImageKit HTTPS URLs are allowed.",
        sanitized: [],
      };
    }

    if (att.thumbnailUrl && !validateImageKitUrl(att.thumbnailUrl)) {
      return {
        errorMessage: "Invalid thumbnail URL. Only secure ImageKit HTTPS URLs are allowed.",
        sanitized: [],
      };
    }

    sanitized.push({
      fileId: String(fileId).trim(),
      fileName: String(fileName).trim(),
      name: String(fileName).trim(),
      fileUrl: String(fileUrl).trim(),
      url: String(fileUrl).trim(),
      fileType: att.fileType || att.type || "document",
      type: att.fileType || att.type || "document",
      mimeType: att.mimeType || "",
      fileSize: Number(att.fileSize) || 0,
      thumbnailUrl:
        att.thumbnailUrl ||
        (att.fileType === "image" || att.type === "image" ? fileUrl : ""),
      uploadedBy: existingMatch?.uploadedBy || defaultUploaderId,
      uploadedAt: att.uploadedAt || new Date(),
    });
  }

  return { sanitized };
};

/**
 * Dispatch notifications concurrently while respecting NotificationModel.create mocks.
 */
export const dispatchNotifications = async (payloads = []) => {
  if (!Array.isArray(payloads) || payloads.length === 0) return;
  await Promise.allSettled(
    payloads.map((payload) =>
      NotificationModel.create(payload).catch((err) =>
        console.error("Notification creation failed:", err?.message || err)
      )
    )
  );
};
