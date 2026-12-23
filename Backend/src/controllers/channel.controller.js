import mongoose from "mongoose";
import ChannelModel from "../models/channel.model.js";
import ChannelMemberModel from "../models/channelMember.model.js";
import ChannelAuditLogModel from "../models/channelAuditLog.model.js";
import MessageModel from "../models/message.model.js";
import UserModel from "../models/user.model.js";
import {
  CHANNEL_ROLES,
  CHANNEL_ACTIONS,
  normalizeChannelSettings,
  isSystemAdmin,
  canPerform,
  getChannelPermissions,
  logSystemAdminChannelAction,
  sanitizeMessageText,
} from "../utils/channelPermission.util.js";
import {
  emitToChannel,
  emitToUser,
  joinUserToChannelRoom,
  removeUserFromChannelRoom,
} from "../socket/socket.service.js";
import { SOCKET_EVENTS } from "../socket/socket.events.js";

const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(String(id || ""));

const safeUserDto = (u) => {
  if (!u) return null;
  if (typeof u === "object" && u._id) {
    return {
      id: String(u._id),
      name: u.name || "",
      email: u.email || "",
      avatar: u.avatar || "",
      username: u.username || "",
    };
  }
  return { id: String(u) };
};

const serializeMessage = (m) => {
  if (!m) return null;
  const isDeleted = Boolean(m.isDeleted || m.deletedAt);
  return {
    id: String(m._id),
    channelId: m.channel ? String(m.channel) : null,
    threadType: m.threadType || "channel",
    type: m.type || "text",
    text: isDeleted ? "This message was deleted" : m.text || "",
    sender: safeUserDto(m.sender),
    replyTo: m.replyTo ? String(m.replyTo) : null,
    createdAt: m.createdAt,
    editedAt: m.editedAt || null,
    isEdited: Boolean(m.isEdited || m.editedAt),
    deletedAt: m.deletedAt || null,
    isDeleted,
  };
};

const serializeChannel = (c, membership = null, user = null, extra = {}) => {
  const settings = normalizeChannelSettings(c.settings);
  const sysAdmin = isSystemAdmin(user);
  const isMember = Boolean(membership);
  const permissions = user ? getChannelPermissions(user, membership, c) : undefined;
  return {
    id: String(c._id),
    name: c.name,
    description: c.description || "",
    avatar: c.avatar || "",
    type: c.type || "group",
    projectId: c.projectId ? String(c.projectId) : null,
    teamId: c.teamId ? String(c.teamId) : null,
    createdBy: c.createdBy ? String(c.createdBy) : null,
    settings,
    isPrivate: settings.isPrivate,
    lastMessageAt: c.lastMessageAt || c.updatedAt || c.createdAt,
    createdAt: c.createdAt,
    isMember,
    myRole: membership?.role || null,
    isAdminAccess: sysAdmin && !isMember,
    isMuted: Boolean(membership?.isMuted),
    lastReadAt: membership?.lastReadAt || null,
    ...(permissions ? { permissions } : {}),
    ...extra,
  };
};

const syncLegacyChannelArrays = async (channelId) => {
  const members = await ChannelMemberModel.find({ channelId })
    .select("userId role")
    .lean();
  const memberIds = members.map((m) => m.userId);
  const adminIds = members
    .filter((m) => m.role === CHANNEL_ROLES.OWNER || m.role === CHANNEL_ROLES.ADMIN)
    .map((m) => m.userId);

  await ChannelModel.findByIdAndUpdate(channelId, {
    $set: { members: memberIds, admins: adminIds },
  });
};

const createAndBroadcastSystemMessage = async (channelId, actorId, text) => {
  const safeText = sanitizeMessageText(text, 500);
  if (!safeText) return null;

  const msg = await MessageModel.create({
    threadType: "channel",
    channel: channelId,
    sender: actorId,
    type: "system",
    text: safeText,
  });

  await ChannelModel.findByIdAndUpdate(channelId, {
    $set: { lastMessageAt: msg.createdAt },
  });

  const populated = await MessageModel.findById(msg._id)
    .populate("sender", "name email avatar username")
    .lean();

  const dto = serializeMessage(populated);
  emitToChannel(channelId, SOCKET_EVENTS.MESSAGE_NEW, {
    channelId: String(channelId),
    message: dto,
  });
  return dto;
};

const resolveMembership = async (channelId, userId) => {
  let membership = await ChannelMemberModel.findOne({ channelId, userId }).lean();
  if (membership) return membership;

  const channel = await ChannelModel.findById(channelId)
    .select("createdBy members admins")
    .lean();
  if (!channel) return null;

  const uidStr = String(userId);
  const isLegacyMember =
    Array.isArray(channel.members) &&
    channel.members.some((m) => String(m) === uidStr);
  const isCreator = channel.createdBy && String(channel.createdBy) === uidStr;
  if (!isLegacyMember && !isCreator) return null;

  const isLegacyAdmin =
    Array.isArray(channel.admins) &&
    channel.admins.some((a) => String(a) === uidStr);

  const role = isCreator
    ? CHANNEL_ROLES.OWNER
    : isLegacyAdmin
    ? CHANNEL_ROLES.ADMIN
    : CHANNEL_ROLES.MEMBER;

  return ChannelMemberModel.findOneAndUpdate(
    { channelId, userId },
    {
      $setOnInsert: {
        channelId,
        userId,
        role,
        joinedAt: new Date(),
        lastReadAt: new Date(),
      },
    },
    { upsert: true, new: true }
  ).lean();
};

const hasPendingJoinRequest = (channel, userId) => {
  const uid = String(userId);
  return (
    Array.isArray(channel?.joinRequests) &&
    channel.joinRequests.some(
      (r) => String(r?.userId?._id || r?.userId) === uid && r.status === "pending"
    )
  );
};

/**
 * @route   POST /api/channels
 */
export const createChannel = async (req, res) => {
  try {
    const rawName = String(req.body?.name || "").trim();
    const description = sanitizeMessageText(req.body?.description || "", 500);
    const avatar = typeof req.body?.avatar === "string" ? req.body.avatar.trim() : "";
    const memberIdsInput = Array.isArray(req.body?.memberIds) ? req.body.memberIds : [];
    const projectId = isValidObjectId(req.body?.projectId) ? req.body.projectId : null;
    const teamId = isValidObjectId(req.body?.teamId) ? req.body.teamId : null;

    if (!rawName || rawName.length < 2) {
      return res.status(400).json({
        success: false,
        code: "VALIDATION_ERROR",
        message: "Channel name must be at least 2 characters",
      });
    }

    const normalizedName = rawName.toLowerCase();
    const existing = await ChannelModel.findOne({ name: normalizedName }).lean();
    if (existing) {
      return res.status(409).json({
        success: false,
        code: "CHANNEL_EXISTS",
        message: `Channel "${normalizedName}" already exists`,
      });
    }

    const validInitialIds = [
      ...new Set(
        memberIdsInput
          .map((id) => String(id || ""))
          .filter((id) => isValidObjectId(id) && id !== String(req.user._id))
      ),
    ];

    const validUsers =
      validInitialIds.length > 0
        ? await UserModel.find({ _id: { $in: validInitialIds } })
            .select("_id name")
            .lean()
        : [];

    const allMemberIds = [req.user._id, ...validUsers.map((u) => u._id)];

    const channel = await ChannelModel.create({
      name: normalizedName,
      description,
      avatar,
      type: "group",
      projectId,
      teamId,
      createdBy: req.user._id,
      settings: normalizeChannelSettings(req.body?.settings),
      lastMessageAt: new Date(),
      members: allMemberIds,
      admins: [req.user._id],
    });

    const memberDocs = [
      {
        channelId: channel._id,
        userId: req.user._id,
        role: CHANNEL_ROLES.OWNER,
        addedBy: req.user._id,
        joinedAt: new Date(),
        lastReadAt: new Date(),
      },
      ...validUsers.map((u) => ({
        channelId: channel._id,
        userId: u._id,
        role: CHANNEL_ROLES.MEMBER,
        addedBy: req.user._id,
        joinedAt: new Date(),
        lastReadAt: new Date(),
      })),
    ];

    await ChannelMemberModel.insertMany(memberDocs, { ordered: false }).catch(() => {});

    for (const uid of allMemberIds) {
      await joinUserToChannelRoom(uid, channel._id);
    }

    await createAndBroadcastSystemMessage(
      channel._id,
      req.user._id,
      `${req.user.name || "Someone"} created #${channel.name}`
    );

    const dto = serializeChannel(channel, memberDocs[0], req.user, {
      memberCount: allMemberIds.length,
      unreadCount: 0,
      lastMessage: null,
    });

    for (const u of validUsers) {
      emitToUser(u._id, SOCKET_EVENTS.CHANNEL_MEMBER_ADDED, {
        channelId: String(channel._id),
        channel: { ...dto, isMember: true, myRole: CHANNEL_ROLES.MEMBER },
        userId: String(u._id),
      });
    }

    return res.status(201).json({ success: true, channel: dto });
  } catch (error) {
    console.error("createChannel error:", error.message);
    return res.status(500).json({ success: false, message: "Failed to create channel" });
  }
};

/**
 * @route   GET /api/channels
 * @desc    Return ALL visible channels in user's team/org (or all for system admin).
 *          Private channels are hidden from non-members (except system admins).
 *          Sorted: channels I belong to first, then others (by lastMessageAt desc).
 */
export const listMyChannels = async (req, res) => {
  try {
    const userId = req.user._id;
    const sysAdmin = isSystemAdmin(req.user);

    // Backfill legacy channel memberships for this user if needed
    const legacyMine = await ChannelModel.find({
      $or: [{ members: userId }, { createdBy: userId }],
    })
      .select("_id")
      .lean();
    for (const lc of legacyMine) {
      await resolveMembership(lc._id, userId);
    }

    const [allChannels, memberships] = await Promise.all([
      ChannelModel.find({}).sort({ lastMessageAt: -1, updatedAt: -1 }).lean(),
      ChannelMemberModel.find({ userId }).lean(),
    ]);

    const membershipMap = new Map(
      memberships.map((m) => [String(m.channelId), m])
    );

    // Filter out private channels for non-members (unless system admin)
    const visibleChannels = allChannels.filter((c) => {
      const m = membershipMap.get(String(c._id));
      return canPerform(req.user, m, CHANNEL_ACTIONS.VIEW_CHANNEL, c);
    });

    if (visibleChannels.length === 0) {
      return res.status(200).json({ success: true, channels: [] });
    }

    const visibleIds = visibleChannels.map((c) => c._id);
    const readableIds = visibleChannels
      .filter((c) =>
        canPerform(
          req.user,
          membershipMap.get(String(c._id)),
          CHANNEL_ACTIONS.READ_MESSAGES,
          c
        )
      )
      .map((c) => c._id);

    const [memberCounts, lastMessages] = await Promise.all([
      ChannelMemberModel.aggregate([
        { $match: { channelId: { $in: visibleIds } } },
        { $group: { _id: "$channelId", count: { $sum: 1 } } },
      ]),
      readableIds.length > 0
        ? MessageModel.aggregate([
            {
              $match: {
                threadType: "channel",
                channel: { $in: readableIds },
              },
            },
            { $sort: { createdAt: -1 } },
            { $group: { _id: "$channel", doc: { $first: "$$ROOT" } } },
          ])
        : [],
    ]);

    const countMap = new Map(memberCounts.map((mc) => [String(mc._id), mc.count]));
    const lastMsgMap = new Map(
      lastMessages.map((lm) => [String(lm._id), serializeMessage(lm.doc)])
    );

    // Single aggregation for unread counts across all member channels (fixes N+1)
    const memberChannelFilters = [];
    for (const c of visibleChannels) {
      const cid = String(c._id);
      const m = membershipMap.get(cid);
      const canRead = canPerform(req.user, m, CHANNEL_ACTIONS.READ_MESSAGES, c);
      if (m && canRead) {
        memberChannelFilters.push({
          channel: c._id,
          createdAt: { $gt: m.lastReadAt || new Date(0) },
        });
      }
    }

    const unreadAgg =
      memberChannelFilters.length > 0
        ? await MessageModel.aggregate([
            {
              $match: {
                threadType: "channel",
                sender: { $ne: userId },
                isDeleted: { $ne: true },
                $or: memberChannelFilters,
              },
            },
            { $group: { _id: "$channel", count: { $sum: 1 } } },
          ])
        : [];
    const unreadMap = new Map(unreadAgg.map((u) => [String(u._id), u.count]));

    const results = visibleChannels.map((c) => {
      const cid = String(c._id);
      const m = membershipMap.get(cid) || null;
      const canRead = canPerform(req.user, m, CHANNEL_ACTIONS.READ_MESSAGES, c);
      const fallbackMemberCount = Math.max(
        countMap.get(cid) || 0,
        Array.isArray(c.members) ? c.members.length : 0
      );

      return serializeChannel(c, m, req.user, {
        memberCount: fallbackMemberCount,
        unreadCount: m ? unreadMap.get(cid) || 0 : 0,
        lastMessage: canRead ? lastMsgMap.get(cid) || null : null,
        hasPendingRequest: !m && !sysAdmin ? hasPendingJoinRequest(c, userId) : false,
      });
    });

    // Sort: member channels first, then non-member channels (preserving lastMessageAt desc)
    results.sort((a, b) => {
      if (a.isMember !== b.isMember) return a.isMember ? -1 : 1;
      return new Date(b.lastMessageAt || 0) - new Date(a.lastMessageAt || 0);
    });

    return res.status(200).json({ success: true, channels: results });
  } catch (error) {
    console.error("listMyChannels error:", error.message);
    return res.status(500).json({ success: false, message: "Failed to load channels" });
  }
};

/**
 * @route   GET /api/channels/:id
 * @desc    Full details for members & system admins; locked preview only for non-members on public channels.
 */
export const getChannelDetails = async (req, res) => {
  try {
    const channelId = req.params.id;
    if (!isValidObjectId(channelId)) {
      return res.status(400).json({ success: false, code: "INVALID_ID", message: "Invalid channel ID" });
    }

    const [channel, membership] = await Promise.all([
      ChannelModel.findById(channelId).lean(),
      resolveMembership(channelId, req.user._id),
    ]);

    if (!channel) {
      return res.status(404).json({ success: false, code: "NOT_FOUND", message: "Channel not found" });
    }

    if (!canPerform(req.user, membership, CHANNEL_ACTIONS.VIEW_CHANNEL, channel)) {
      return res.status(403).json({
        success: false,
        code: "NOT_A_MEMBER",
        message: "You are not a member of this private channel",
      });
    }

    const memberCount = await ChannelMemberModel.countDocuments({ channelId });
    const canViewMembers = canPerform(
      req.user,
      membership,
      CHANNEL_ACTIONS.VIEW_MEMBERS,
      channel
    );

    // Non-member preview (no member list, no messages)
    if (!canViewMembers) {
      return res.status(200).json({
        success: true,
        channel: serializeChannel(channel, null, req.user, {
          memberCount: Math.max(memberCount, Array.isArray(channel.members) ? channel.members.length : 0),
          hasPendingRequest: hasPendingJoinRequest(channel, req.user._id),
        }),
      });
    }

    await logSystemAdminChannelAction(req.user, membership, channelId, "VIEW_CHANNEL_DETAILS");

    const memberRows = await ChannelMemberModel.find({ channelId })
      .populate("userId", "name email avatar username")
      .sort({ joinedAt: 1 })
      .lean();

    const members = memberRows
      .filter((m) => m.userId)
      .map((m) => ({
        userId: String(m.userId._id),
        name: m.userId.name || "",
        email: m.userId.email || "",
        avatar: m.userId.avatar || "",
        username: m.userId.username || "",
        role: m.role,
        joinedAt: m.joinedAt,
        isMuted: Boolean(m.isMuted),
      }));

    const pendingRequestsCount = Array.isArray(channel.joinRequests)
      ? channel.joinRequests.filter((r) => r.status === "pending").length
      : 0;

    return res.status(200).json({
      success: true,
      channel: serializeChannel(channel, membership, req.user, {
        memberCount: members.length,
        members,
        pendingRequestsCount,
      }),
    });
  } catch (error) {
    console.error("getChannelDetails error:", error.message);
    return res.status(500).json({ success: false, message: "Failed to load channel details" });
  }
};

/**
 * @route   PATCH /api/channels/:id
 */
export const updateChannelInfo = async (req, res) => {
  try {
    const channelId = req.params.id;
    if (!isValidObjectId(channelId)) {
      return res.status(400).json({ success: false, message: "Invalid channel ID" });
    }

    const [channel, membership] = await Promise.all([
      ChannelModel.findById(channelId),
      resolveMembership(channelId, req.user._id),
    ]);

    if (!channel) {
      return res.status(404).json({ success: false, message: "Channel not found" });
    }
    if (!canPerform(req.user, membership, CHANNEL_ACTIONS.EDIT_INFO, channel)) {
      return res.status(403).json({
        success: false,
        code: membership ? "FORBIDDEN" : "NOT_A_MEMBER",
        message: "Only channel admins can edit channel info",
      });
    }

    const updates = [];
    if (req.body?.name !== undefined) {
      const nextName = String(req.body.name || "").trim().toLowerCase();
      if (nextName.length < 2) {
        return res.status(400).json({
          success: false,
          message: "Channel name must be at least 2 characters",
        });
      }
      if (nextName !== channel.name) {
        const dup = await ChannelModel.findOne({
          name: nextName,
          _id: { $ne: channel._id },
        }).lean();
        if (dup) {
          return res.status(409).json({
            success: false,
            message: `Channel "${nextName}" already exists`,
          });
        }
        channel.name = nextName;
        updates.push(`renamed the channel to #${nextName}`);
      }
    }

    if (req.body?.description !== undefined) {
      channel.description = sanitizeMessageText(req.body.description || "", 500);
      updates.push("updated the description");
    }

    if (req.body?.avatar !== undefined) {
      channel.avatar = typeof req.body.avatar === "string" ? req.body.avatar.trim() : "";
    }

    await channel.save();
    await logSystemAdminChannelAction(req.user, membership, channelId, "EDIT_CHANNEL_INFO", {
      name: channel.name,
      updates,
    });

    const dto = serializeChannel(channel, membership, req.user);
    emitToChannel(channelId, SOCKET_EVENTS.CHANNEL_UPDATED, {
      channelId: String(channelId),
      channel: dto,
    });

    if (updates.length > 0) {
      await createAndBroadcastSystemMessage(
        channelId,
        req.user._id,
        `${req.user.name || "Someone"} ${updates.join(" and ")}`
      );
    }

    return res.status(200).json({ success: true, channel: dto });
  } catch (error) {
    console.error("updateChannelInfo error:", error.message);
    return res.status(500).json({ success: false, message: "Failed to update channel" });
  }
};

/**
 * @route   PATCH /api/channels/:id/settings
 */
export const updateChannelSettings = async (req, res) => {
  try {
    const channelId = req.params.id;
    if (!isValidObjectId(channelId)) {
      return res.status(400).json({ success: false, message: "Invalid channel ID" });
    }

    const [channel, membership] = await Promise.all([
      ChannelModel.findById(channelId),
      resolveMembership(channelId, req.user._id),
    ]);

    if (!channel) {
      return res.status(404).json({ success: false, message: "Channel not found" });
    }
    if (!canPerform(req.user, membership, CHANNEL_ACTIONS.EDIT_SETTINGS, channel)) {
      return res.status(403).json({
        success: false,
        code: membership ? "FORBIDDEN" : "NOT_A_MEMBER",
        message: "Only channel admins can change settings",
      });
    }

    const current = normalizeChannelSettings(channel.settings);
    const nextSettings = {
      onlyAdminsCanSend:
        req.body?.onlyAdminsCanSend !== undefined
          ? Boolean(req.body.onlyAdminsCanSend)
          : current.onlyAdminsCanSend,
      onlyAdminsCanEditInfo:
        req.body?.onlyAdminsCanEditInfo !== undefined
          ? Boolean(req.body.onlyAdminsCanEditInfo)
          : current.onlyAdminsCanEditInfo,
      onlyAdminsCanAddMembers:
        req.body?.onlyAdminsCanAddMembers !== undefined
          ? Boolean(req.body.onlyAdminsCanAddMembers)
          : current.onlyAdminsCanAddMembers,
      isPrivate:
        req.body?.isPrivate !== undefined ? Boolean(req.body.isPrivate) : current.isPrivate,
    };

    channel.settings = nextSettings;
    await channel.save();
    await logSystemAdminChannelAction(
      req.user,
      membership,
      channelId,
      "UPDATE_CHANNEL_SETTINGS",
      nextSettings
    );

    emitToChannel(channelId, SOCKET_EVENTS.CHANNEL_SETTINGS_CHANGED, {
      channelId: String(channelId),
      settings: nextSettings,
    });

    if (nextSettings.onlyAdminsCanSend !== current.onlyAdminsCanSend) {
      await createAndBroadcastSystemMessage(
        channelId,
        req.user._id,
        nextSettings.onlyAdminsCanSend
          ? `${req.user.name || "An admin"} turned on admin-only messaging`
          : `${req.user.name || "An admin"} allowed all members to send messages`
      );
    }

    return res.status(200).json({
      success: true,
      settings: nextSettings,
      channel: serializeChannel(channel, membership, req.user),
    });
  } catch (error) {
    console.error("updateChannelSettings error:", error.message);
    return res.status(500).json({ success: false, message: "Failed to update settings" });
  }
};

/**
 * @route   DELETE /api/channels/:id
 */
export const deleteChannel = async (req, res) => {
  try {
    const channelId = req.params.id;
    if (!isValidObjectId(channelId)) {
      return res.status(400).json({ success: false, message: "Invalid channel ID" });
    }

    const [channel, membership] = await Promise.all([
      ChannelModel.findById(channelId).lean(),
      resolveMembership(channelId, req.user._id),
    ]);
    if (!channel) {
      return res.status(404).json({ success: false, message: "Channel not found" });
    }
    if (!canPerform(req.user, membership, CHANNEL_ACTIONS.DELETE_CHANNEL, channel)) {
      return res.status(403).json({
        success: false,
        code: membership ? "FORBIDDEN" : "NOT_A_MEMBER",
        message: "Only the channel owner can delete this channel",
      });
    }

    await logSystemAdminChannelAction(req.user, membership, channelId, "DELETE_CHANNEL", {
      name: channel.name,
    });

    const members = await ChannelMemberModel.find({ channelId }).select("userId").lean();
    await Promise.all([
      ChannelModel.findByIdAndDelete(channelId),
      ChannelMemberModel.deleteMany({ channelId }),
      MessageModel.deleteMany({ threadType: "channel", channel: channelId }),
    ]);

    emitToChannel(channelId, SOCKET_EVENTS.CHANNEL_DELETED, {
      channelId: String(channelId),
    });
    for (const m of members) {
      emitToUser(m.userId, SOCKET_EVENTS.CHANNEL_DELETED, { channelId: String(channelId) });
      await removeUserFromChannelRoom(m.userId, channelId);
    }

    return res.status(200).json({ success: true, channelId: String(channelId) });
  } catch (error) {
    console.error("deleteChannel error:", error.message);
    return res.status(500).json({ success: false, message: "Failed to delete channel" });
  }
};

/**
 * @route   POST /api/channels/:id/members
 */
export const addChannelMembers = async (req, res) => {
  try {
    const channelId = req.params.id;
    if (!isValidObjectId(channelId)) {
      return res.status(400).json({ success: false, message: "Invalid channel ID" });
    }

    const [channel, membership] = await Promise.all([
      ChannelModel.findById(channelId).lean(),
      resolveMembership(channelId, req.user._id),
    ]);

    if (!channel) {
      return res.status(404).json({ success: false, message: "Channel not found" });
    }
    if (!canPerform(req.user, membership, CHANNEL_ACTIONS.ADD_MEMBER, channel)) {
      return res.status(403).json({
        success: false,
        code: membership ? "FORBIDDEN" : "NOT_A_MEMBER",
        message: "Only channel admins can add members",
      });
    }

    const inputIds = Array.isArray(req.body?.userIds)
      ? req.body.userIds
      : req.body?.userId
      ? [req.body.userId]
      : [];

    const uniqueIds = [...new Set(inputIds.map((id) => String(id || "")).filter(isValidObjectId))];
    if (uniqueIds.length === 0) {
      return res.status(400).json({ success: false, message: "Provide at least one valid user ID" });
    }

    const existingRows = await ChannelMemberModel.find({
      channelId,
      userId: { $in: uniqueIds },
    })
      .select("userId")
      .lean();
    const existingSet = new Set(existingRows.map((r) => String(r.userId)));

    const newIds = uniqueIds.filter((id) => !existingSet.has(id));
    if (newIds.length === 0) {
      return res.status(200).json({ success: true, added: [] });
    }

    const users = await UserModel.find({ _id: { $in: newIds } })
      .select("name email avatar username")
      .lean();

    if (users.length === 0) {
      return res.status(404).json({ success: false, message: "No matching users found" });
    }

    const docs = users.map((u) => ({
      channelId,
      userId: u._id,
      role: CHANNEL_ROLES.MEMBER,
      addedBy: req.user._id,
      joinedAt: new Date(),
      lastReadAt: new Date(),
    }));

    await ChannelMemberModel.insertMany(docs, { ordered: false }).catch(() => {});
    await syncLegacyChannelArrays(channelId);
    await logSystemAdminChannelAction(req.user, membership, channelId, "ADD_MEMBERS", {
      addedUserIds: users.map((u) => String(u._id)),
    });

    const addedMembers = [];
    for (const u of users) {
      const memberDto = {
        userId: String(u._id),
        name: u.name || "",
        email: u.email || "",
        avatar: u.avatar || "",
        username: u.username || "",
        role: CHANNEL_ROLES.MEMBER,
        joinedAt: new Date(),
        isMuted: false,
      };
      addedMembers.push(memberDto);
      await joinUserToChannelRoom(u._id, channelId);
      const payload = {
        channelId: String(channelId),
        userId: String(u._id),
        member: memberDto,
      };
      emitToChannel(channelId, SOCKET_EVENTS.CHANNEL_MEMBER_ADDED, payload);
      emitToUser(u._id, SOCKET_EVENTS.CHANNEL_MEMBER_ADDED, payload);
      await createAndBroadcastSystemMessage(
        channelId,
        req.user._id,
        `${req.user.name || "Someone"} added ${u.name || "a member"}`
      );
    }

    return res.status(201).json({ success: true, added: addedMembers });
  } catch (error) {
    console.error("addChannelMembers error:", error.message);
    return res.status(500).json({ success: false, message: "Failed to add members" });
  }
};

/**
 * @route   DELETE /api/channels/:id/members/:userId
 */
export const removeOrLeaveMember = async (req, res) => {
  try {
    const channelId = req.params.id;
    const targetUserId = req.params.userId;
    if (!isValidObjectId(channelId) || !isValidObjectId(targetUserId)) {
      return res.status(400).json({ success: false, message: "Invalid ID" });
    }

    const [channel, actorMembership, targetMembership] = await Promise.all([
      ChannelModel.findById(channelId).lean(),
      resolveMembership(channelId, req.user._id),
      resolveMembership(channelId, targetUserId),
    ]);

    if (!channel) {
      return res.status(404).json({ success: false, message: "Channel not found" });
    }
    if (!targetMembership) {
      return res.status(404).json({ success: false, message: "Member not found in channel" });
    }

    const isSelf = String(req.user._id) === String(targetUserId);

    if (isSelf) {
      if (!canPerform(req.user, actorMembership, CHANNEL_ACTIONS.LEAVE_CHANNEL, channel)) {
        return res.status(400).json({
          success: false,
          code: "OWNER_CANNOT_LEAVE",
          message: "Transfer ownership before leaving the channel",
        });
      }
    } else {
      if (
        !canPerform(
          req.user,
          actorMembership,
          CHANNEL_ACTIONS.REMOVE_MEMBER,
          channel,
          targetMembership.role
        )
      ) {
        return res.status(403).json({
          success: false,
          code: actorMembership ? "FORBIDDEN" : "NOT_A_MEMBER",
          message: "You do not have permission to remove this member",
        });
      }
    }

    const targetUser = await UserModel.findById(targetUserId).select("name").lean();
    await ChannelMemberModel.deleteOne({ channelId, userId: targetUserId });
    await logSystemAdminChannelAction(req.user, actorMembership, channelId, "REMOVE_MEMBER", {
      targetUserId: String(targetUserId),
    });

    if (targetMembership.role === CHANNEL_ROLES.ADMIN) {
      const remainingAdmins = await ChannelMemberModel.countDocuments({
        channelId,
        role: { $in: [CHANNEL_ROLES.OWNER, CHANNEL_ROLES.ADMIN] },
      });
      if (remainingAdmins === 0) {
        const oldest = await ChannelMemberModel.findOne({ channelId })
          .sort({ joinedAt: 1 })
          .lean();
        if (oldest) {
          await ChannelMemberModel.findByIdAndUpdate(oldest._id, {
            $set: { role: CHANNEL_ROLES.ADMIN },
          });
          const promotedUser = await UserModel.findById(oldest.userId).select("name").lean();
          emitToChannel(channelId, SOCKET_EVENTS.CHANNEL_MEMBER_ROLE_CHANGED, {
            channelId: String(channelId),
            userId: String(oldest.userId),
            role: CHANNEL_ROLES.ADMIN,
          });
          await createAndBroadcastSystemMessage(
            channelId,
            req.user._id,
            `${promotedUser?.name || "A member"} was automatically promoted to admin`
          );
        }
      }
    }

    await syncLegacyChannelArrays(channelId);

    const payload = {
      channelId: String(channelId),
      userId: String(targetUserId),
      isSelf,
    };
    emitToChannel(channelId, SOCKET_EVENTS.CHANNEL_MEMBER_REMOVED, payload);
    emitToUser(targetUserId, SOCKET_EVENTS.CHANNEL_MEMBER_REMOVED, payload);
    await removeUserFromChannelRoom(targetUserId, channelId);

    await createAndBroadcastSystemMessage(
      channelId,
      req.user._id,
      isSelf
        ? `${req.user.name || "A member"} left the channel`
        : `${req.user.name || "Someone"} removed ${targetUser?.name || "a member"}`
    );

    return res.status(200).json({
      success: true,
      channelId: String(channelId),
      userId: String(targetUserId),
      left: isSelf,
    });
  } catch (error) {
    console.error("removeOrLeaveMember error:", error.message);
    return res.status(500).json({ success: false, message: "Failed to remove member" });
  }
};

/**
 * @route   PATCH /api/channels/:id/members/:userId/role
 */
export const changeMemberRole = async (req, res) => {
  try {
    const channelId = req.params.id;
    const targetUserId = req.params.userId;
    const nextRole = String(req.body?.role || "").toLowerCase();

    if (!isValidObjectId(channelId) || !isValidObjectId(targetUserId)) {
      return res.status(400).json({ success: false, message: "Invalid ID" });
    }
    if (!Object.values(CHANNEL_ROLES).includes(nextRole)) {
      return res.status(400).json({ success: false, message: "Invalid role" });
    }

    const [channel, actorMembership, targetMembership] = await Promise.all([
      ChannelModel.findById(channelId),
      resolveMembership(channelId, req.user._id),
      resolveMembership(channelId, targetUserId),
    ]);

    if (!channel) {
      return res.status(404).json({ success: false, message: "Channel not found" });
    }
    if (!targetMembership) {
      return res.status(404).json({ success: false, message: "Member not found" });
    }

    const targetUser = await UserModel.findById(targetUserId).select("name").lean();

    if (nextRole === CHANNEL_ROLES.OWNER) {
      if (!canPerform(req.user, actorMembership, CHANNEL_ACTIONS.TRANSFER_OWNERSHIP, channel)) {
        return res.status(403).json({
          success: false,
          code: "FORBIDDEN",
          message: "Only the owner can transfer ownership",
        });
      }
      if (actorMembership) {
        await ChannelMemberModel.updateOne(
          { channelId, userId: req.user._id },
          { $set: { role: CHANNEL_ROLES.ADMIN } }
        );
      }
      await ChannelMemberModel.updateOne(
        { channelId, userId: targetUserId },
        { $set: { role: CHANNEL_ROLES.OWNER } }
      );
      channel.createdBy = targetUserId;
      await channel.save();
      await syncLegacyChannelArrays(channelId);
      await logSystemAdminChannelAction(req.user, actorMembership, channelId, "TRANSFER_OWNERSHIP", {
        targetUserId: String(targetUserId),
      });

      emitToChannel(channelId, SOCKET_EVENTS.CHANNEL_MEMBER_ROLE_CHANGED, {
        channelId: String(channelId),
        userId: String(targetUserId),
        role: CHANNEL_ROLES.OWNER,
      });
      await createAndBroadcastSystemMessage(
        channelId,
        req.user._id,
        `${req.user.name || "Owner"} transferred ownership to ${targetUser?.name || "a member"}`
      );
      return res.status(200).json({ success: true, userId: String(targetUserId), role: nextRole });
    }

    const action =
      nextRole === CHANNEL_ROLES.ADMIN
        ? CHANNEL_ACTIONS.PROMOTE_ADMIN
        : CHANNEL_ACTIONS.DEMOTE_ADMIN;

    if (!canPerform(req.user, actorMembership, action, channel, targetMembership.role)) {
      return res.status(403).json({
        success: false,
        code: actorMembership ? "FORBIDDEN" : "NOT_A_MEMBER",
        message:
          nextRole === CHANNEL_ROLES.MEMBER
            ? "Only the channel owner can demote an admin"
            : "Only channel admins can promote members",
      });
    }

    await ChannelMemberModel.updateOne(
      { channelId, userId: targetUserId },
      { $set: { role: nextRole } }
    );
    await syncLegacyChannelArrays(channelId);
    await logSystemAdminChannelAction(req.user, actorMembership, channelId, "CHANGE_MEMBER_ROLE", {
      targetUserId: String(targetUserId),
      role: nextRole,
    });

    emitToChannel(channelId, SOCKET_EVENTS.CHANNEL_MEMBER_ROLE_CHANGED, {
      channelId: String(channelId),
      userId: String(targetUserId),
      role: nextRole,
    });

    await createAndBroadcastSystemMessage(
      channelId,
      req.user._id,
      nextRole === CHANNEL_ROLES.ADMIN
        ? `${req.user.name || "Someone"} made ${targetUser?.name || "a member"} an admin`
        : `${req.user.name || "Someone"} removed ${targetUser?.name || "a member"} as admin`
    );

    return res.status(200).json({
      success: true,
      userId: String(targetUserId),
      role: nextRole,
    });
  } catch (error) {
    console.error("changeMemberRole error:", error.message);
    return res.status(500).json({ success: false, message: "Failed to change member role" });
  }
};

/**
 * @route   POST /api/channels/:id/join-requests
 */
export const requestToJoinChannel = async (req, res) => {
  try {
    const channelId = req.params.id;
    if (!isValidObjectId(channelId)) {
      return res.status(400).json({ success: false, message: "Invalid channel ID" });
    }

    const [channel, membership] = await Promise.all([
      ChannelModel.findById(channelId),
      resolveMembership(channelId, req.user._id),
    ]);
    if (!channel) {
      return res.status(404).json({ success: false, message: "Channel not found" });
    }
    if (!canPerform(req.user, membership, CHANNEL_ACTIONS.REQUEST_JOIN, channel)) {
      return res.status(403).json({
        success: false,
        code: membership ? "ALREADY_MEMBER" : "NOT_A_MEMBER",
        message: membership
          ? "You are already a member of this channel"
          : "Cannot request to join this channel",
      });
    }

    if (hasPendingJoinRequest(channel, req.user._id)) {
      return res.status(200).json({ success: true, alreadyRequested: true });
    }

    channel.joinRequests = [
      ...(channel.joinRequests || []).filter(
        (r) => String(r.userId) !== String(req.user._id) || r.status !== "pending"
      ),
      {
        userId: req.user._id,
        status: "pending",
        requestedAt: new Date(),
      },
    ];
    await channel.save();

    // Notify channel admins & owners live
    const admins = await ChannelMemberModel.find({
      channelId,
      role: { $in: [CHANNEL_ROLES.OWNER, CHANNEL_ROLES.ADMIN] },
    })
      .select("userId")
      .lean();

    const payload = {
      channelId: String(channelId),
      channelName: channel.name,
      requester: safeUserDto(req.user),
      requestedAt: new Date().toISOString(),
    };
    for (const a of admins) {
      emitToUser(a.userId, SOCKET_EVENTS.CHANNEL_JOIN_REQUEST, payload);
    }

    return res.status(201).json({ success: true, status: "pending" });
  } catch (error) {
    console.error("requestToJoinChannel error:", error.message);
    return res.status(500).json({ success: false, message: "Failed to request join" });
  }
};

/**
 * @route   GET /api/channels/:id/join-requests
 */
export const listJoinRequests = async (req, res) => {
  try {
    const channelId = req.params.id;
    if (!isValidObjectId(channelId)) {
      return res.status(400).json({ success: false, message: "Invalid channel ID" });
    }

    const [channel, membership] = await Promise.all([
      ChannelModel.findById(channelId)
        .populate("joinRequests.userId", "name email avatar username")
        .lean(),
      resolveMembership(channelId, req.user._id),
    ]);
    if (!channel) {
      return res.status(404).json({ success: false, message: "Channel not found" });
    }
    if (!canPerform(req.user, membership, CHANNEL_ACTIONS.MANAGE_JOIN_REQUESTS, channel)) {
      return res.status(403).json({
        success: false,
        code: membership ? "FORBIDDEN" : "NOT_A_MEMBER",
        message: "Only channel admins can view join requests",
      });
    }

    const pending = (channel.joinRequests || [])
      .filter((r) => r.status === "pending" && r.userId)
      .map((r) => ({
        userId: String(r.userId._id),
        name: r.userId.name || "",
        email: r.userId.email || "",
        avatar: r.userId.avatar || "",
        username: r.userId.username || "",
        requestedAt: r.requestedAt,
        status: r.status,
      }));

    return res.status(200).json({ success: true, requests: pending });
  } catch (error) {
    console.error("listJoinRequests error:", error.message);
    return res.status(500).json({ success: false, message: "Failed to load join requests" });
  }
};

const handleJoinRequestDecision = (decision) => async (req, res) => {
  try {
    const channelId = req.params.id;
    const requestUserId = req.params.requestUserId;
    if (!isValidObjectId(channelId) || !isValidObjectId(requestUserId)) {
      return res.status(400).json({ success: false, message: "Invalid ID" });
    }

    const [channel, membership] = await Promise.all([
      ChannelModel.findById(channelId),
      resolveMembership(channelId, req.user._id),
    ]);
    if (!channel) {
      return res.status(404).json({ success: false, message: "Channel not found" });
    }
    if (!canPerform(req.user, membership, CHANNEL_ACTIONS.MANAGE_JOIN_REQUESTS, channel)) {
      return res.status(403).json({
        success: false,
        code: membership ? "FORBIDDEN" : "NOT_A_MEMBER",
        message: "Only channel admins can manage join requests",
      });
    }

    const targetReq = (channel.joinRequests || []).find(
      (r) => String(r.userId) === String(requestUserId) && r.status === "pending"
    );
    if (!targetReq) {
      return res.status(404).json({ success: false, message: "Pending request not found" });
    }

    targetReq.status = decision;
    targetReq.reviewedBy = req.user._id;
    targetReq.reviewedAt = new Date();
    await channel.save();

    await logSystemAdminChannelAction(
      req.user,
      membership,
      channelId,
      decision === "approved" ? "APPROVE_JOIN_REQUEST" : "REJECT_JOIN_REQUEST",
      { requestUserId: String(requestUserId) }
    );

    if (decision === "approved") {
      const userDoc = await UserModel.findById(requestUserId)
        .select("name email avatar username")
        .lean();
      await ChannelMemberModel.findOneAndUpdate(
        { channelId, userId: requestUserId },
        {
          $setOnInsert: {
            channelId,
            userId: requestUserId,
            role: CHANNEL_ROLES.MEMBER,
            addedBy: req.user._id,
            joinedAt: new Date(),
            lastReadAt: new Date(),
          },
        },
        { upsert: true, new: true }
      );
      await syncLegacyChannelArrays(channelId);
      await joinUserToChannelRoom(requestUserId, channelId);

      const memberDto = {
        userId: String(requestUserId),
        name: userDoc?.name || "",
        email: userDoc?.email || "",
        avatar: userDoc?.avatar || "",
        username: userDoc?.username || "",
        role: CHANNEL_ROLES.MEMBER,
        joinedAt: new Date(),
        isMuted: false,
      };
      const payload = {
        channelId: String(channelId),
        userId: String(requestUserId),
        member: memberDto,
      };
      emitToChannel(channelId, SOCKET_EVENTS.CHANNEL_MEMBER_ADDED, payload);
      emitToUser(requestUserId, SOCKET_EVENTS.CHANNEL_MEMBER_ADDED, payload);

      await createAndBroadcastSystemMessage(
        channelId,
        req.user._id,
        `${req.user.name || "An admin"} approved ${userDoc?.name || "a member"}'s join request`
      );
    }

    return res.status(200).json({ success: true, status: decision, userId: String(requestUserId) });
  } catch (error) {
    console.error("handleJoinRequestDecision error:", error.message);
    return res.status(500).json({ success: false, message: "Failed to process join request" });
  }
};

export const approveJoinRequest = handleJoinRequestDecision("approved");
export const rejectJoinRequest = handleJoinRequestDecision("rejected");

/**
 * @route   GET /api/channels/:id/messages?before=<cursor>&limit=30
 */
export const getChannelMessages = async (req, res) => {
  try {
    const channelId = req.params.id;
    if (!isValidObjectId(channelId)) {
      return res.status(400).json({ success: false, message: "Invalid channel ID" });
    }

    const [channel, membership] = await Promise.all([
      ChannelModel.findById(channelId).lean(),
      resolveMembership(channelId, req.user._id),
    ]);
    if (!channel) {
      return res.status(404).json({ success: false, message: "Channel not found" });
    }
    if (!canPerform(req.user, membership, CHANNEL_ACTIONS.READ_MESSAGES, channel)) {
      return res.status(403).json({
        success: false,
        code: "NOT_A_MEMBER",
        message: "You must be a member of this channel to view messages",
      });
    }

    await logSystemAdminChannelAction(req.user, membership, channelId, "READ_MESSAGES");

    const limit = Math.min(Math.max(parseInt(req.query?.limit, 10) || 30, 1), 100);
    const before = req.query?.before;

    const filter = { threadType: "channel", channel: channelId };
    if (before) {
      const beforeDate = new Date(before);
      if (!Number.isNaN(beforeDate.getTime())) {
        filter.createdAt = { $lt: beforeDate };
      } else if (isValidObjectId(before)) {
        filter._id = { $lt: new mongoose.Types.ObjectId(before) };
      }
    }

    const docs = await MessageModel.find(filter)
      .sort({ createdAt: -1 })
      .limit(limit + 1)
      .populate("sender", "name email avatar username")
      .lean();

    const hasMore = docs.length > limit;
    const sliced = hasMore ? docs.slice(0, limit) : docs;
    const nextCursor =
      hasMore && sliced.length > 0 ? sliced[sliced.length - 1].createdAt.toISOString() : null;

    return res.status(200).json({
      success: true,
      messages: sliced.map(serializeMessage),
      hasMore,
      nextCursor,
    });
  } catch (error) {
    console.error("getChannelMessages error:", error.message);
    return res.status(500).json({ success: false, message: "Failed to load messages" });
  }
};

/**
 * @route   POST /api/channels/:id/messages
 */
export const sendChannelMessage = async (req, res) => {
  try {
    const channelId = req.params.id;
    if (!isValidObjectId(channelId)) {
      return res.status(400).json({ success: false, message: "Invalid channel ID" });
    }

    const [channel, membership] = await Promise.all([
      ChannelModel.findById(channelId).lean(),
      resolveMembership(channelId, req.user._id),
    ]);

    if (!channel) {
      return res.status(404).json({ success: false, message: "Channel not found" });
    }
    if (!canPerform(req.user, membership, CHANNEL_ACTIONS.SEND_MESSAGE, channel)) {
      return res.status(403).json({
        success: false,
        code: membership ? "CHANNEL_ADMIN_ONLY" : "NOT_A_MEMBER",
        message: membership
          ? "Only admins can send messages in this channel"
          : "You must be a member of this channel to send messages",
      });
    }

    const text = sanitizeMessageText(req.body?.text || "", 4000);
    if (!text) {
      return res.status(400).json({
        success: false,
        code: "VALIDATION_ERROR",
        message: "Message text cannot be empty",
      });
    }

    const replyTo = isValidObjectId(req.body?.replyTo) ? req.body.replyTo : null;

    const msg = await MessageModel.create({
      threadType: "channel",
      channel: channelId,
      sender: req.user._id,
      type: "text",
      text,
      replyTo,
    });

    await ChannelModel.findByIdAndUpdate(channelId, {
      $set: { lastMessageAt: msg.createdAt },
    });

    if (membership) {
      await ChannelMemberModel.updateOne(
        { channelId, userId: req.user._id },
        { $set: { lastReadAt: msg.createdAt } }
      );
    }

    await logSystemAdminChannelAction(req.user, membership, channelId, "SEND_MESSAGE", {
      messageId: String(msg._id),
    });

    const populated = await MessageModel.findById(msg._id)
      .populate("sender", "name email avatar username")
      .lean();

    const dto = serializeMessage(populated);
    emitToChannel(channelId, SOCKET_EVENTS.MESSAGE_NEW, {
      channelId: String(channelId),
      message: dto,
      clientTempId: req.body?.clientTempId || null,
    });

    return res.status(201).json({ success: true, message: dto });
  } catch (error) {
    console.error("sendChannelMessage error:", error.message);
    return res.status(500).json({ success: false, message: "Failed to send message" });
  }
};

/**
 * @route   DELETE /api/channels/:id/messages/:messageId
 */
export const softDeleteChannelMessage = async (req, res) => {
  try {
    const channelId = req.params.id;
    const messageId = req.params.messageId;
    if (!isValidObjectId(channelId) || !isValidObjectId(messageId)) {
      return res.status(400).json({ success: false, message: "Invalid ID" });
    }

    const [channel, membership, message] = await Promise.all([
      ChannelModel.findById(channelId).lean(),
      resolveMembership(channelId, req.user._id),
      MessageModel.findOne({ _id: messageId, channel: channelId, threadType: "channel" }),
    ]);

    if (!channel || !message) {
      return res.status(404).json({ success: false, message: "Message not found" });
    }

    const isSender = String(message.sender) === String(req.user._id);
    if (
      !isSender &&
      !canPerform(req.user, membership, CHANNEL_ACTIONS.DELETE_MESSAGE, channel)
    ) {
      return res.status(403).json({
        success: false,
        code: membership ? "FORBIDDEN" : "NOT_A_MEMBER",
        message: "You do not have permission to delete this message",
      });
    }

    message.isDeleted = true;
    message.deletedAt = new Date();
    message.text = "This message was deleted";
    await message.save();

    await logSystemAdminChannelAction(req.user, membership, channelId, "DELETE_MESSAGE", {
      messageId: String(message._id),
    });

    emitToChannel(channelId, SOCKET_EVENTS.MESSAGE_DELETED, {
      channelId: String(channelId),
      messageId: String(message._id),
      deletedAt: message.deletedAt.toISOString(),
    });

    return res.status(200).json({
      success: true,
      messageId: String(message._id),
      deletedAt: message.deletedAt,
    });
  } catch (error) {
    console.error("softDeleteChannelMessage error:", error.message);
    return res.status(500).json({ success: false, message: "Failed to delete message" });
  }
};

/**
 * @route   POST /api/channels/:id/read
 */
export const markChannelRead = async (req, res) => {
  try {
    const channelId = req.params.id;
    if (!isValidObjectId(channelId)) {
      return res.status(400).json({ success: false, message: "Invalid channel ID" });
    }

    const membership = await resolveMembership(channelId, req.user._id);
    if (!membership) {
      return res.status(403).json({
        success: false,
        code: "NOT_A_MEMBER",
        message: "Not a channel member",
      });
    }

    const now = new Date();
    await ChannelMemberModel.updateOne(
      { channelId, userId: req.user._id },
      { $set: { lastReadAt: now } }
    );

    return res.status(200).json({ success: true, lastReadAt: now });
  } catch (error) {
    console.error("markChannelRead error:", error.message);
    return res.status(500).json({ success: false, message: "Failed to mark channel read" });
  }
};

/**
 * @route   POST /api/channels/:id/mute
 */
export const toggleChannelMute = async (req, res) => {
  try {
    const channelId = req.params.id;
    if (!isValidObjectId(channelId)) {
      return res.status(400).json({ success: false, message: "Invalid channel ID" });
    }

    const membership = await resolveMembership(channelId, req.user._id);
    if (!membership) {
      return res.status(403).json({
        success: false,
        code: "NOT_A_MEMBER",
        message: "Not a channel member",
      });
    }

    const nextMuted =
      req.body?.isMuted !== undefined ? Boolean(req.body.isMuted) : !membership.isMuted;

    await ChannelMemberModel.updateOne(
      { channelId, userId: req.user._id },
      { $set: { isMuted: nextMuted } }
    );

    return res.status(200).json({ success: true, isMuted: nextMuted });
  } catch (error) {
    console.error("toggleChannelMute error:", error.message);
    return res.status(500).json({ success: false, message: "Failed to toggle mute" });
  }
};

/**
 * @route   GET /api/channels/:id/audit-logs
 * @desc    System admin ONLY — returns ChannelAuditLog entries for this channel
 */
export const getChannelAuditLogs = async (req, res) => {
  try {
    if (!isSystemAdmin(req.user)) {
      return res.status(403).json({
        success: false,
        code: "FORBIDDEN",
        message: "System admin access required",
      });
    }
    const channelId = req.params.id;
    if (!isValidObjectId(channelId)) {
      return res.status(400).json({ success: false, message: "Invalid channel ID" });
    }

    const logs = await ChannelAuditLogModel.find({ channelId })
      .sort({ time: -1 })
      .limit(100)
      .populate("adminId", "name email avatar")
      .lean();

    return res.status(200).json({
      success: true,
      logs: logs.map((l) => ({
        id: String(l._id),
        adminId: l.adminId?._id ? String(l.adminId._id) : String(l.adminId),
        adminName: l.adminId?.name || "",
        adminEmail: l.adminId?.email || "",
        channelId: String(l.channelId),
        action: l.action,
        time: l.time,
        details: l.details || {},
      })),
    });
  } catch (error) {
    console.error("getChannelAuditLogs error:", error.message);
    return res.status(500).json({ success: false, message: "Failed to load audit logs" });
  }
};
