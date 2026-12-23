import mongoose from "mongoose";
import ChannelModel from "../models/channel.model.js";
import MessageModel from "../models/message.model.js";
import UserModel from "../models/user.model.js";
import NotificationModel from "../models/notification.model.js";
import { createAndEmitNotification } from "../services/notification.service.js";
import { SOCKET_EVENTS } from "../socket/socket.events.js";
import { emitToUser, emitToChannel, getIO, getPresenceManager } from "../socket/socket.service.js";

const DEFAULT_CHANNELS = [
  { name: "general", description: "Company-wide discussions and updates" },
  { name: "project-announcements", description: "Milestones and project launches" },
  { name: "dev-team", description: "Engineering and technical coordination" },
];

const CHANNEL_MEMBER_SELECT = "name username email avatar role jobTitle";

const formatChannelDoc = (c) => {
  const adminIds = new Set((c.admins || []).map((a) => String(a?._id || a)));
  if (c.createdBy) adminIds.add(String(c.createdBy?._id || c.createdBy));

  const members = (c.members || [])
    .filter(Boolean)
    .map((m) => {
      const id = String(m?._id || m);
      return {
        id,
        _id: id,
        name: m.name || m.username || "Team Member",
        username: m.username || "",
        email: m.email || "",
        avatar: m.avatar || "",
        jobTitle: m.jobTitle || m.role || "Member",
        role: m.role || "Member",
        isAdmin: adminIds.has(id),
      };
    });

  return {
    id: c._id.toString(),
    _id: c._id.toString(),
    name: c.name,
    description: c.description || "",
    type: "channel",
    createdBy: c.createdBy ? String(c.createdBy?._id || c.createdBy) : null,
    admins: [...adminIds],
    members,
  };
};

const ensureDefaultChannels = async () => {
  const count = await ChannelModel.countDocuments();
  if (count === 0) {
    await ChannelModel.insertMany(DEFAULT_CHANNELS).catch(() => null);
  }
  return ChannelModel.find()
    .populate("members", CHANNEL_MEMBER_SELECT)
    .sort({ createdAt: 1 })
    .lean();
};

const summarizeReactions = (reactions = [], currentUserId) => {
  if (!Array.isArray(reactions) || reactions.length === 0) return [];
  const me = String(currentUserId || "");
  const map = new Map();
  for (const r of reactions) {
    if (!r?.emoji) continue;
    const key = String(r.emoji);
    const entry = map.get(key) || { emoji: key, users: [] };
    if (r.user) entry.users.push(String(r.user));
    map.set(key, entry);
  }
  return [...map.values()].map((e) => ({
    emoji: e.emoji,
    count: e.users.length,
    reactedByMe: e.users.includes(me),
  }));
};

const formatMessageDoc = (msg, currentUserId) => {
  const senderObj = msg.sender || {};
  const senderId = (senderObj._id || senderObj).toString();
  return {
    id: msg._id.toString(),
    _id: msg._id.toString(),
    threadType: msg.threadType,
    senderId,
    sender: senderObj.name || senderObj.username || "Team Member",
    senderAvatar: senderObj.avatar || "",
    text: msg.isDeleted ? "This message was deleted" : msg.text,
    attachment: !msg.isDeleted && msg.attachment?.title ? msg.attachment : null,
    isEdited: Boolean(msg.isEdited),
    editedAt: msg.editedAt || null,
    isDeleted: Boolean(msg.isDeleted),
    deletedAt: msg.deletedAt || null,
    deliveredAt: msg.deliveredAt || null,
    readAt: msg.readAt || null,
    reactions: msg.isDeleted ? [] : summarizeReactions(msg.reactions, currentUserId),
    createdAt: msg.createdAt,
    time: new Date(msg.createdAt).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    }),
    isMe: senderId === currentUserId.toString(),
  };
};

/**
 * @desc    Get persistent messaging channels
 * @route   GET /api/messages/channels
 * @access  Private
 */
export const getChannels = async (req, res) => {
  try {
    const channels = await ensureDefaultChannels();
    return res.status(200).json({
      success: true,
      channels: channels.map(formatChannelDoc),
    });
  } catch (error) {
    console.error("getChannels error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error fetching channels",
    });
  }
};

/**
 * @desc    Get persisted messages & shared files for a channel or DM thread
 * @route   GET /api/messages/thread?type=channel|dm&targetId=...
 * @access  Private
 */
export const getMessagesThread = async (req, res) => {
  try {
    const { type = "channel", targetId } = req.query || {};
    if (!targetId || !mongoose.Types.ObjectId.isValid(targetId)) {
      return res.status(400).json({
        success: false,
        message: "Valid conversation targetId is required",
      });
    }

    const userId = req.user._id;
    const query =
      type === "dm"
        ? {
            threadType: "dm",
            $or: [
              { sender: userId, recipient: targetId },
              { sender: targetId, recipient: userId },
            ],
          }
        : {
            threadType: "channel",
            channel: targetId,
          };

    const [docs, me] = await Promise.all([
      MessageModel.find(query)
        .populate("sender", "name username email avatar")
        .sort({ createdAt: 1 })
        .limit(150)
        .lean(),
      UserModel.findById(userId).select("mutedConversations").lean(),
    ]);

    if (type === "dm") {
      const now = new Date();
      const unreadResult = await MessageModel.updateMany(
        {
          threadType: "dm",
          sender: targetId,
          recipient: userId,
          readAt: null,
        },
        [
          {
            $set: {
              deliveredAt: { $ifNull: ["$deliveredAt", now] },
              readAt: now,
            },
          },
        ],
      ).catch(() => null);
      if (unreadResult?.modifiedCount > 0) {
        emitToUser(targetId, SOCKET_EVENTS.MESSAGE_READ, {
          threadType: "dm",
          targetId: String(userId),
          readAt: now.toISOString(),
        });
      }
    } else if (type === "channel") {
      await MessageModel.updateMany(
        {
          threadType: "channel",
          channel: targetId,
          sender: { $ne: userId },
          readBy: { $ne: userId },
        },
        { $addToSet: { readBy: userId } },
      ).catch(() => null);
    }

    const threadKey = `${type}:${targetId}`;
    const muted = Array.isArray(me?.mutedConversations)
      ? me.mutedConversations.includes(threadKey)
      : false;

    const messages = docs.map((d) => formatMessageDoc(d, userId));
    const sharedFiles = messages
      .filter((m) => m.attachment?.title)
      .map((m) => ({
        id: m.id,
        name: m.attachment.title,
        size: m.attachment.size || "—",
        url: m.attachment.url || "",
      }));

    return res.status(200).json({
      success: true,
      messages,
      sharedFiles,
      muted,
    });
  } catch (error) {
    console.error("getMessagesThread error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error fetching conversation messages",
    });
  }
};

/**
 * @desc    Send a persisted message to a channel or colleague DM
 * @route   POST /api/messages
 * @access  Private
 */
export const sendMessage = async (req, res) => {
  try {
    const { threadType = "channel", targetId, text, attachment } = req.body || {};
    if (!targetId || !mongoose.Types.ObjectId.isValid(targetId)) {
      return res.status(400).json({
        success: false,
        message: "Valid target conversation ID is required",
      });
    }
    if (!text || !String(text).trim()) {
      return res.status(400).json({
        success: false,
        message: "Message text cannot be empty",
      });
    }

    const isDmRecipientOnline =
      threadType === "dm" &&
      getPresenceManager().isOnline(targetId);

    const payload = {
      threadType: threadType === "dm" ? "dm" : "channel",
      sender: req.user._id,
      text: String(text).trim(),
      ...(threadType === "dm" ? { recipient: targetId } : { channel: targetId }),
      ...(isDmRecipientOnline ? { deliveredAt: new Date() } : {}),
      ...(attachment?.title && { attachment }),
    };

    const created = await MessageModel.create(payload);
    const populated = await MessageModel.findById(created._id)
      .populate("sender", "name username email avatar")
      .lean();

    if (threadType === "dm" && targetId.toString() !== req.user._id.toString()) {
      const recipientUser = await UserModel.findById(targetId)
        .select("notificationPreferences mutedConversations")
        .lean();
      const prefsAllow = recipientUser?.notificationPreferences?.directMessages !== false;
      const recipientMuted = Array.isArray(recipientUser?.mutedConversations)
        ? recipientUser.mutedConversations.includes(`dm:${req.user._id.toString()}`)
        : false;
      if (prefsAllow && !recipientMuted) {
        await createAndEmitNotification({
          recipient: targetId,
          sender: req.user._id,
          type: "message",
          title: "New direct message",
          message: `${req.user.name || "A teammate"}: ${String(text).trim().slice(0, 80)}`,
          link: "/messages",
          entityType: "message",
          entityId: created._id,
        }).catch(() => null);
      }
    }

    const senderMessage = formatMessageDoc(populated, req.user._id);
    if (threadType === "dm") {
      emitToUser(targetId, SOCKET_EVENTS.MESSAGE_NEW, {
        ...senderMessage,
        targetId: String(req.user._id),
        isMe: false,
      });
      emitToUser(req.user._id, SOCKET_EVENTS.MESSAGE_NEW, {
        ...senderMessage,
        targetId: String(targetId),
        isMe: true,
      });
    } else {
      getIO()?.emit(SOCKET_EVENTS.MESSAGE_NEW, {
        ...senderMessage,
        targetId: String(targetId),
        isMe: false,
      });
    }

    return res.status(201).json({
      success: true,
      message: senderMessage,
    });
  } catch (error) {
    console.error("sendMessage error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error sending message",
    });
  }
};

/**
 * @desc    Toggle mute notifications state for a conversation thread
 * @route   PATCH /api/messages/mute
 * @access  Private
 */
export const toggleMuteThread = async (req, res) => {
  try {
    const { threadType = "channel", targetId, muted } = req.body || {};
    if (!targetId) {
      return res.status(400).json({
        success: false,
        message: "targetId is required",
      });
    }

    const threadKey = `${threadType === "dm" ? "dm" : "channel"}:${targetId}`;
    const shouldMute = Boolean(muted);
    const updateOp = shouldMute
      ? { $addToSet: { mutedConversations: threadKey } }
      : { $pull: { mutedConversations: threadKey } };

    await UserModel.findByIdAndUpdate(req.user._id, updateOp);
    return res.status(200).json({
      success: true,
      muted: shouldMute,
    });
  } catch (error) {
    console.error("toggleMuteThread error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error updating mute setting",
    });
  }
};

/**
 * @desc    Update/edit a message sent by the authenticated user
 * @route   PATCH /api/messages/:id
 * @access  Private
 */
export const updateMessage = async (req, res) => {
  try {
    const { id } = req.params;
    const { text } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid message ID format",
      });
    }
    if (!text || !String(text).trim()) {
      return res.status(400).json({
        success: false,
        message: "Message text cannot be empty",
      });
    }

    const msg = await MessageModel.findById(id);
    if (!msg) {
      return res.status(404).json({
        success: false,
        message: "Message not found",
      });
    }
    if (msg.isDeleted) {
      return res.status(400).json({
        success: false,
        message: "Cannot edit a deleted message",
      });
    }

    if (msg.sender.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: "You can only edit your own messages",
      });
    }

    msg.text = String(text).trim();
    msg.isEdited = true;
    msg.editedAt = new Date();
    await msg.save();

    const populated = await MessageModel.findById(msg._id)
      .populate("sender", "name username email avatar")
      .lean();
    const formatted = formatMessageDoc(populated, req.user._id);

    if (msg.threadType === "dm" && msg.recipient) {
      emitToUser(msg.recipient, SOCKET_EVENTS.MESSAGE_UPDATED, {
        ...formatted,
        targetId: String(req.user._id),
        isMe: false,
      });
      emitToUser(req.user._id, SOCKET_EVENTS.MESSAGE_UPDATED, {
        ...formatted,
        targetId: String(msg.recipient),
        isMe: true,
      });
    } else if (msg.channel) {
      getIO()?.emit(SOCKET_EVENTS.MESSAGE_UPDATED, {
        ...formatted,
        targetId: String(msg.channel),
        isMe: false,
      });
    }

    return res.status(200).json({
      success: true,
      message: formatted,
    });
  } catch (error) {
    console.error("updateMessage error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error updating message",
    });
  }
};

/**
 * @desc    Delete a message sent by the authenticated user (or admin)
 * @route   DELETE /api/messages/:id
 * @access  Private
 */
export const deleteMessage = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid message ID format",
      });
    }

    const msg = await MessageModel.findById(id);
    if (!msg) {
      return res.status(404).json({
        success: false,
        message: "Message not found",
      });
    }
    if (msg.isDeleted) {
      return res.status(400).json({
        success: false,
        message: "Cannot edit a deleted message",
      });
    }

    const isOwner = msg.sender.toString() === req.user._id.toString();
    const isAdmin = String(req.user.role || "").toLowerCase() === "admin";
    if (!isOwner && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to delete this message",
      });
    }

    msg.isDeleted = true;
    msg.deletedAt = new Date();
    msg.text = "This message was deleted";
    msg.attachment = undefined;
    await msg.save();

    if (msg.threadType === "dm" && msg.recipient) {
      emitToUser(msg.recipient, SOCKET_EVENTS.MESSAGE_DELETED, {
        id: String(id),
        threadType: "dm",
        targetId: String(msg.sender),
        isDeleted: true,
        deletedAt: msg.deletedAt,
        text: msg.text,
      });
      emitToUser(msg.sender, SOCKET_EVENTS.MESSAGE_DELETED, {
        id: String(id),
        threadType: "dm",
        targetId: String(msg.recipient),
        isDeleted: true,
        deletedAt: msg.deletedAt,
        text: msg.text,
      });
    } else if (msg.channel) {
      getIO()?.emit(SOCKET_EVENTS.MESSAGE_DELETED, {
        id: String(id),
        threadType: "channel",
        targetId: String(msg.channel),
        isDeleted: true,
        deletedAt: msg.deletedAt,
        text: msg.text,
      });
    }

    return res.status(200).json({
      success: true,
      id: String(id),
      message: "Message deleted",
    });
  } catch (error) {
    console.error("deleteMessage error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error deleting message",
    });
  }
};

/**
 * @desc    Toggle an emoji reaction on a message
 * @route   POST /api/messages/:id/reaction
 * @access  Private
 */
export const toggleMessageReaction = async (req, res) => {
  try {
    const { id } = req.params;
    const { emoji } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid message ID format",
      });
    }
    if (!emoji || typeof emoji !== "string" || !emoji.trim()) {
      return res.status(400).json({
        success: false,
        message: "Reaction emoji is required",
      });
    }

    const msg = await MessageModel.findById(id);
    if (!msg) {
      return res.status(404).json({
        success: false,
        message: "Message not found",
      });
    }
    if (msg.isDeleted) {
      return res.status(400).json({
        success: false,
        message: "Cannot react to a deleted message",
      });
    }

    const cleanEmoji = emoji.trim().slice(0, 16);
    const userIdStr = req.user._id.toString();
    const existingIdx = (msg.reactions || []).findIndex(
      (r) => r.emoji === cleanEmoji && String(r.user) === userIdStr,
    );

    if (existingIdx !== -1) {
      msg.reactions.splice(existingIdx, 1);
    } else {
      msg.reactions.push({ emoji: cleanEmoji, user: req.user._id });
    }
    await msg.save();

    const payloadBase = {
      id: String(msg._id),
      threadType: msg.threadType,
      rawReactions: msg.reactions,
    };

    if (msg.threadType === "dm" && msg.recipient) {
      emitToUser(msg.recipient, SOCKET_EVENTS.MESSAGE_REACTION, {
        ...payloadBase,
        targetId: String(msg.sender),
        reactions: summarizeReactions(msg.reactions, msg.recipient),
      });
      emitToUser(msg.sender, SOCKET_EVENTS.MESSAGE_REACTION, {
        ...payloadBase,
        targetId: String(msg.recipient),
        reactions: summarizeReactions(msg.reactions, msg.sender),
      });
    } else if (msg.channel) {
      getIO()?.emit(SOCKET_EVENTS.MESSAGE_REACTION, {
        ...payloadBase,
        targetId: String(msg.channel),
        reactions: summarizeReactions(msg.reactions, null),
      });
    }

    return res.status(200).json({
      success: true,
      id: String(msg._id),
      reactions: summarizeReactions(msg.reactions, req.user._id),
    });
  } catch (error) {
    console.error("toggleMessageReaction error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error updating reaction",
    });
  }
};

/**
 * @desc    Mark all unread DM messages in a thread as read
 * @route   PATCH /api/messages/read
 * @access  Private
 */
export const markThreadRead = async (req, res) => {
  try {
    const { threadType = "dm", targetId } = req.body || {};
    if (!targetId || !mongoose.Types.ObjectId.isValid(targetId)) {
      return res.status(200).json({ success: true, modifiedCount: 0 });
    }

    if (threadType === "channel") {
      const chResult = await MessageModel.updateMany(
        {
          threadType: "channel",
          channel: targetId,
          sender: { $ne: req.user._id },
          readBy: { $ne: req.user._id },
        },
        { $addToSet: { readBy: req.user._id } },
      );
      return res.status(200).json({
        success: true,
        modifiedCount: chResult?.modifiedCount || 0,
      });
    }

    if (threadType !== "dm") {
      return res.status(200).json({ success: true, modifiedCount: 0 });
    }

    const now = new Date();
    const result = await MessageModel.updateMany(
      {
        threadType: "dm",
        sender: targetId,
        recipient: req.user._id,
        readAt: null,
      },
      [
        {
          $set: {
            deliveredAt: { $ifNull: ["$deliveredAt", now] },
            readAt: now,
          },
        },
      ],
    );

    if (result?.modifiedCount > 0) {
      emitToUser(targetId, SOCKET_EVENTS.MESSAGE_READ, {
        threadType: "dm",
        targetId: String(req.user._id),
        readAt: now.toISOString(),
      });
    }

    return res.status(200).json({
      success: true,
      modifiedCount: result?.modifiedCount || 0,
      readAt: now.toISOString(),
    });
  } catch (error) {
    console.error("markThreadRead error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error marking messages as read",
    });
  }
};

/**
 * @desc    Get per-DM conversation summaries (last message, timestamp, unread count)
 * @route   GET /api/messages/summaries
 * @access  Private
 */
export const getConversationSummaries = async (req, res) => {
  try {
    const userId = req.user._id;
    const [recentDms, recentChannels] = await Promise.all([
      MessageModel.find({
        threadType: "dm",
        $or: [{ sender: userId }, { recipient: userId }],
      })
        .select("sender recipient text isDeleted readAt createdAt")
        .sort({ createdAt: -1 })
        .limit(500)
        .lean(),
      MessageModel.find({
        threadType: "channel",
        channel: { $ne: null },
      })
        .select("channel sender text isDeleted readBy createdAt")
        .sort({ createdAt: -1 })
        .limit(500)
        .lean(),
    ]);

    const summaries = {};
    const channelSummaries = {};
    const meStr = userId.toString();

    for (const msg of recentDms) {
      const senderStr = String(msg.sender);
      const recipientStr = String(msg.recipient);
      const otherId = senderStr === meStr ? recipientStr : senderStr;
      if (!otherId || otherId === meStr) continue;

      if (!summaries[otherId]) {
        summaries[otherId] = {
          lastMessage: msg.isDeleted ? "This message was deleted" : msg.text,
          lastMessageAt: msg.createdAt,
          isMe: senderStr === meStr,
          unreadCount: 0,
        };
      }

      if (recipientStr === meStr && !msg.readAt && !msg.isDeleted) {
        summaries[otherId].unreadCount += 1;
      }
    }

    for (const msg of recentChannels) {
      const chId = String(msg.channel);
      const senderStr = String(msg.sender);
      if (!chId) continue;

      if (!channelSummaries[chId]) {
        channelSummaries[chId] = {
          lastMessage: msg.isDeleted ? "This message was deleted" : msg.text,
          lastMessageAt: msg.createdAt,
          isMe: senderStr === meStr,
          unreadCount: 0,
        };
      }

      const alreadyRead =
        Array.isArray(msg.readBy) &&
        msg.readBy.some((id) => String(id) === meStr);
      if (senderStr !== meStr && !alreadyRead && !msg.isDeleted) {
        channelSummaries[chId].unreadCount += 1;
      }
    }

    return res.status(200).json({
      success: true,
      summaries,
      channelSummaries,
    });
  } catch (error) {
    console.error("getConversationSummaries error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error fetching conversation summaries",
    });
  }
};

const canManageChannel = (channel, user) => {
  if (!channel || !user) return false;
  if (String(user.role || "").toLowerCase() === "admin") return true;
  const uid = String(user._id);
  if (channel.createdBy && String(channel.createdBy) === uid) return true;
  if (Array.isArray(channel.admins) && channel.admins.some((a) => String(a) === uid)) {
    return true;
  }
  // Allow team members to manage default/unowned channels that have no admins assigned yet
  const hasOwnerOrAdmin =
    Boolean(channel.createdBy) ||
    (Array.isArray(channel.admins) && channel.admins.length > 0);
  return !hasOwnerOrAdmin;
};

const emitChannelUpdated = async (channelId, eventType = "updated") => {
  try {
    const io = getIO();
    if (!io) return;
    const populated = await ChannelModel.findById(channelId)
      .populate("members", CHANNEL_MEMBER_SELECT)
      .lean();
    if (!populated) return;
    io.emit("channel:updated", {
      eventType,
      channel: formatChannelDoc(populated),
    });
  } catch (err) {
    console.error("emitChannelUpdated error:", err.message);
  }
};

/**
 * @desc    Create a new channel
 * @route   POST /api/messages/channels
 * @access  Private
 */
export const createChannel = async (req, res) => {
  try {
    const rawName = String(req.body?.name || "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "-");
    const description = String(req.body?.description || "").trim();
    const rawMembers = Array.isArray(req.body?.memberIds) ? req.body.memberIds : [];

    if (!rawName || rawName.length < 2) {
      return res.status(400).json({
        success: false,
        message: "Channel name must be at least 2 characters",
      });
    }

    const existing = await ChannelModel.findOne({ name: rawName }).lean();
    if (existing) {
      return res.status(409).json({
        success: false,
        message: "A channel with this name already exists",
      });
    }

    const validMemberIds = [
      req.user._id,
      ...rawMembers.filter((id) => mongoose.Types.ObjectId.isValid(id)),
    ];
    const uniqueMemberIds = [...new Set(validMemberIds.map((id) => String(id)))];

    const created = await ChannelModel.create({
      name: rawName,
      description,
      createdBy: req.user._id,
      members: uniqueMemberIds,
      admins: [req.user._id],
    });

    const populated = await ChannelModel.findById(created._id)
      .populate("members", CHANNEL_MEMBER_SELECT)
      .lean();

    const channel = formatChannelDoc(populated);
    emitToChannel(channel._id, "channel:updated", { eventType: "created", channel });

    return res.status(201).json({
      success: true,
      channel,
    });
  } catch (error) {
    console.error("createChannel error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error creating channel",
    });
  }
};

/**
 * @desc    Update channel name or description
 * @route   PATCH /api/messages/channels/:id
 * @access  Private
 */
export const updateChannel = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid channel id" });
    }

    const channel = await ChannelModel.findById(id);
    if (!channel) {
      return res.status(404).json({ success: false, message: "Channel not found" });
    }

    if (!canManageChannel(channel, req.user)) {
      return res.status(403).json({
        success: false,
        message: "Only channel admins can update channel settings",
      });
    }

    if (typeof req.body?.name === "string") {
      const nextName = req.body.name.trim().toLowerCase().replace(/\s+/g, "-");
      if (nextName.length < 2) {
        return res.status(400).json({
          success: false,
          message: "Channel name must be at least 2 characters",
        });
      }
      if (nextName !== channel.name) {
        const dup = await ChannelModel.findOne({ name: nextName, _id: { $ne: id } }).lean();
        if (dup) {
          return res.status(409).json({
            success: false,
            message: "A channel with this name already exists",
          });
        }
        channel.name = nextName;
      }
    }

    if (typeof req.body?.description === "string") {
      channel.description = req.body.description.trim();
    }

    await channel.save();

    const populated = await ChannelModel.findById(id)
      .populate("members", CHANNEL_MEMBER_SELECT)
      .lean();
    const formatted = formatChannelDoc(populated);
    emitToChannel(formatted.id || formatted._id, "channel:updated", { eventType: "updated", channel: formatted });

    return res.status(200).json({ success: true, channel: formatted });
  } catch (error) {
    console.error("updateChannel error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error updating channel",
    });
  }
};

/**
 * @desc    Add member(s) to a channel
 * @route   POST /api/messages/channels/:id/members
 * @access  Private
 */
export const addChannelMember = async (req, res) => {
  try {
    const { id } = req.params;
    const { memberId, memberIds, isAdmin = false } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid channel id" });
    }

    const candidates = Array.isArray(memberIds)
      ? memberIds
      : memberId
      ? [memberId]
      : [];
    const validIds = [...new Set(candidates.filter((m) => mongoose.Types.ObjectId.isValid(m)).map(String))];

    if (validIds.length === 0) {
      return res.status(400).json({ success: false, message: "Valid memberId is required" });
    }

    const channel = await ChannelModel.findById(id);
    if (!channel) {
      return res.status(404).json({ success: false, message: "Channel not found" });
    }

    if (!canManageChannel(channel, req.user)) {
      return res.status(403).json({
        success: false,
        message: "Only channel admins can add members",
      });
    }

    const existingUsers = await UserModel.find({ _id: { $in: validIds } }).select("_id").lean();
    const existingIds = existingUsers.map((u) => String(u._id));
    if (existingIds.length === 0) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    const updateOps = {
      $addToSet: {
        members: { $each: existingIds },
        ...(isAdmin ? { admins: { $each: existingIds } } : {}),
      },
    };

    const updated = await ChannelModel.findByIdAndUpdate(id, updateOps, { new: true })
      .populate("members", CHANNEL_MEMBER_SELECT)
      .lean();

    const formatted = formatChannelDoc(updated);
    emitToChannel(formatted.id || formatted._id, "channel:updated", { eventType: "member_added", channel: formatted });

    return res.status(200).json({ success: true, channel: formatted });
  } catch (error) {
    console.error("addChannelMember error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error adding channel member",
    });
  }
};

/**
 * @desc    Remove a member from a channel
 * @route   DELETE /api/messages/channels/:id/members/:memberId
 * @access  Private
 */
export const removeChannelMember = async (req, res) => {
  try {
    const { id, memberId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(memberId)) {
      return res.status(400).json({ success: false, message: "Invalid id" });
    }

    const channel = await ChannelModel.findById(id);
    if (!channel) {
      return res.status(404).json({ success: false, message: "Channel not found" });
    }

    const isSelf = String(req.user._id) === String(memberId);
    if (!isSelf && !canManageChannel(channel, req.user)) {
      return res.status(403).json({
        success: false,
        message: "Only channel admins can remove members",
      });
    }

    const updated = await ChannelModel.findByIdAndUpdate(
      id,
      {
        $pull: {
          members: memberId,
          admins: memberId,
        },
      },
      { new: true }
    )
      .populate("members", CHANNEL_MEMBER_SELECT)
      .lean();

    const formatted = formatChannelDoc(updated);
    emitToChannel(formatted.id || formatted._id, "channel:updated", { eventType: "member_removed", channel: formatted });

    return res.status(200).json({ success: true, channel: formatted });
  } catch (error) {
    console.error("removeChannelMember error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error removing channel member",
    });
  }
};

/**
 * @desc    Grant or revoke channel admin role for a member
 * @route   PATCH /api/messages/channels/:id/members/:memberId/role
 * @access  Private
 */
export const updateChannelMemberRole = async (req, res) => {
  try {
    const { id, memberId } = req.params;
    const isAdmin = Boolean(req.body?.isAdmin);

    if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(memberId)) {
      return res.status(400).json({ success: false, message: "Invalid id" });
    }

    const channel = await ChannelModel.findById(id);
    if (!channel) {
      return res.status(404).json({ success: false, message: "Channel not found" });
    }

    if (!canManageChannel(channel, req.user)) {
      return res.status(403).json({
        success: false,
        message: "Only channel admins can change member roles",
      });
    }

    const updateOps = isAdmin
      ? { $addToSet: { members: memberId, admins: memberId } }
      : { $pull: { admins: memberId } };

    const updated = await ChannelModel.findByIdAndUpdate(id, updateOps, { new: true })
      .populate("members", CHANNEL_MEMBER_SELECT)
      .lean();

    const formatted = formatChannelDoc(updated);
    emitToChannel(formatted.id || formatted._id, "channel:updated", { eventType: "role_updated", channel: formatted });

    return res.status(200).json({ success: true, channel: formatted });
  } catch (error) {
    console.error("updateChannelMemberRole error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error updating member role",
    });
  }
};
