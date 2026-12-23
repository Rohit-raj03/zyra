import ChannelAuditLogModel from "../models/channelAuditLog.model.js";

export const CHANNEL_ROLES = Object.freeze({
  OWNER: "owner",
  ADMIN: "admin",
  MEMBER: "member",
});

export const CHANNEL_ACTIONS = Object.freeze({
  VIEW_CHANNEL: "view_channel",
  VIEW_MEMBERS: "view_members",
  READ_MESSAGES: "read_messages",
  SEND_MESSAGE: "send_message",
  EDIT_INFO: "edit_info",
  EDIT_SETTINGS: "edit_settings",
  ADD_MEMBER: "add_member",
  REMOVE_MEMBER: "remove_member",
  PROMOTE_ADMIN: "promote_admin",
  DEMOTE_ADMIN: "demote_admin",
  DELETE_CHANNEL: "delete_channel",
  TRANSFER_OWNERSHIP: "transfer_ownership",
  LEAVE_CHANNEL: "leave_channel",
  DELETE_MESSAGE: "delete_message",
  MANAGE_JOIN_REQUESTS: "manage_join_requests",
  REQUEST_JOIN: "request_join",
});

export const DEFAULT_CHANNEL_SETTINGS = Object.freeze({
  onlyAdminsCanSend: false,
  onlyAdminsCanEditInfo: true,
  onlyAdminsCanAddMembers: true,
  isPrivate: false,
});

export const normalizeChannelSettings = (settings = {}) => ({
  onlyAdminsCanSend: Boolean(settings?.onlyAdminsCanSend),
  onlyAdminsCanEditInfo:
    settings?.onlyAdminsCanEditInfo !== undefined
      ? Boolean(settings.onlyAdminsCanEditInfo)
      : true,
  onlyAdminsCanAddMembers:
    settings?.onlyAdminsCanAddMembers !== undefined
      ? Boolean(settings.onlyAdminsCanAddMembers)
      : true,
  isPrivate: Boolean(settings?.isPrivate),
});

export const isAdminOrOwner = (role) =>
  role === CHANNEL_ROLES.OWNER || role === CHANNEL_ROLES.ADMIN;

export const isSystemAdmin = (userOrRole) => {
  if (!userOrRole) return false;
  const r = typeof userOrRole === "string" ? userOrRole : userOrRole.role;
  const normalized = String(r || "").toLowerCase();
  return normalized === "admin" || normalized === "systemadmin";
};

/**
 * Single source of truth for channel RBAC checks.
 * System admins return true BEFORE any other check for all channel actions
 * (including read, send, edit, delete, manage members/roles/settings on non-member channels).
 *
 * Signature:
 *   canPerform(user, membership, action, channel, targetRole?)
 */
export const canPerform = (
  user,
  membership,
  action,
  channel = {},
  targetRole = null
) => {
  // 1. System admin bypass — single centralized check
  if (isSystemAdmin(user)) {
    if (action === CHANNEL_ACTIONS.REQUEST_JOIN) return false;
    return true;
  }

  const role = membership?.role || null;
  const settings = normalizeChannelSettings(channel?.settings || channel);

  // Non-member rules
  if (!role || !Object.values(CHANNEL_ROLES).includes(role)) {
    if (action === CHANNEL_ACTIONS.VIEW_CHANNEL) return !settings.isPrivate;
    if (action === CHANNEL_ACTIONS.REQUEST_JOIN) return !settings.isPrivate;
    return false;
  }

  const privileged = isAdminOrOwner(role);

  switch (action) {
    case CHANNEL_ACTIONS.VIEW_CHANNEL:
    case CHANNEL_ACTIONS.VIEW_MEMBERS:
    case CHANNEL_ACTIONS.READ_MESSAGES:
      return true;

    case CHANNEL_ACTIONS.REQUEST_JOIN:
      return false;

    case CHANNEL_ACTIONS.SEND_MESSAGE:
      return settings.onlyAdminsCanSend ? privileged : true;

    case CHANNEL_ACTIONS.EDIT_INFO:
      return settings.onlyAdminsCanEditInfo ? privileged : true;

    case CHANNEL_ACTIONS.EDIT_SETTINGS:
    case CHANNEL_ACTIONS.MANAGE_JOIN_REQUESTS:
      return privileged;

    case CHANNEL_ACTIONS.ADD_MEMBER:
      return settings.onlyAdminsCanAddMembers ? privileged : true;

    case CHANNEL_ACTIONS.REMOVE_MEMBER:
      if (targetRole === CHANNEL_ROLES.OWNER) return false;
      if (role === CHANNEL_ROLES.OWNER) return true;
      if (role === CHANNEL_ROLES.ADMIN) return targetRole === CHANNEL_ROLES.MEMBER;
      return false;

    case CHANNEL_ACTIONS.PROMOTE_ADMIN:
      return privileged && targetRole === CHANNEL_ROLES.MEMBER;

    case CHANNEL_ACTIONS.DEMOTE_ADMIN:
      return role === CHANNEL_ROLES.OWNER && targetRole === CHANNEL_ROLES.ADMIN;

    case CHANNEL_ACTIONS.DELETE_CHANNEL:
    case CHANNEL_ACTIONS.TRANSFER_OWNERSHIP:
      return role === CHANNEL_ROLES.OWNER;

    case CHANNEL_ACTIONS.LEAVE_CHANNEL:
      return role !== CHANNEL_ROLES.OWNER;

    case CHANNEL_ACTIONS.DELETE_MESSAGE:
      return privileged;

    default:
      return false;
  }
};

/**
 * Compute permission flags sent to frontend so UI hides/disables strictly from backend rules.
 */
export const getChannelPermissions = (user, membership, channel = {}) => ({
  canRead: canPerform(user, membership, CHANNEL_ACTIONS.READ_MESSAGES, channel),
  canViewMembers: canPerform(user, membership, CHANNEL_ACTIONS.VIEW_MEMBERS, channel),
  canSend: canPerform(user, membership, CHANNEL_ACTIONS.SEND_MESSAGE, channel),
  canEditInfo: canPerform(user, membership, CHANNEL_ACTIONS.EDIT_INFO, channel),
  canEditSettings: canPerform(user, membership, CHANNEL_ACTIONS.EDIT_SETTINGS, channel),
  canAddMembers: canPerform(user, membership, CHANNEL_ACTIONS.ADD_MEMBER, channel),
  canManageJoinRequests: canPerform(
    user,
    membership,
    CHANNEL_ACTIONS.MANAGE_JOIN_REQUESTS,
    channel
  ),
  canDeleteChannel: canPerform(user, membership, CHANNEL_ACTIONS.DELETE_CHANNEL, channel),
  canTransferOwnership: canPerform(
    user,
    membership,
    CHANNEL_ACTIONS.TRANSFER_OWNERSHIP,
    channel
  ),
  canLeave: canPerform(user, membership, CHANNEL_ACTIONS.LEAVE_CHANNEL, channel),
  canRequestJoin: canPerform(user, membership, CHANNEL_ACTIONS.REQUEST_JOIN, channel),
  isSystemAdminAccess: isSystemAdmin(user) && !membership,
});

/**
 * Write an audit log entry whenever a system admin performs an action in a channel
 * they are NOT a member of. Non-blocking; never exposed to normal users.
 */
export const logSystemAdminChannelAction = async (
  user,
  membership,
  channelId,
  action,
  details = {}
) => {
  if (!isSystemAdmin(user) || membership || !channelId) return false;
  try {
    await ChannelAuditLogModel.create({
      adminId: user._id || user.id,
      channelId,
      action,
      time: new Date(),
      details,
    });
    return true;
  } catch (err) {
    console.warn("ChannelAuditLog write failed:", err.message);
    return false;
  }
};

/**
 * Strip HTML tags/control characters and enforce 4000-character limit.
 */
export const sanitizeMessageText = (rawText = "", maxLength = 4000) => {
  if (typeof rawText !== "string") return "";
  const stripped = rawText
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]*>/g, "")
    .replace(/\u0000/g, "")
    .trim();
  return stripped.slice(0, maxLength);
};

export default {
  CHANNEL_ROLES,
  CHANNEL_ACTIONS,
  DEFAULT_CHANNEL_SETTINGS,
  normalizeChannelSettings,
  isAdminOrOwner,
  isSystemAdmin,
  canPerform,
  getChannelPermissions,
  logSystemAdminChannelAction,
  sanitizeMessageText,
};
