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

export const isAdminOrOwner = (role) =>
  role === CHANNEL_ROLES.OWNER || role === CHANNEL_ROLES.ADMIN;

export const isSystemAdmin = (userOrRole) => {
  if (!userOrRole) return false;
  const r = typeof userOrRole === "string" ? userOrRole : userOrRole.role;
  const normalized = String(r || "").toLowerCase();
  return normalized === "admin" || normalized === "systemadmin";
};

/**
 * UI mirror of Backend canPerform(user, membership, action, channel, targetRole?).
 * Always remember: the backend enforces every permission check authoritatively.
 */
export const canPerform = (user, membership, action, channel = {}, targetRole = null) => {
  if (isSystemAdmin(user)) {
    if (action === CHANNEL_ACTIONS.REQUEST_JOIN) return false;
    return true;
  }

  const role = typeof membership === "string" ? membership : membership?.role || null;
  const settings = channel?.settings || channel || {};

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
      return settings.onlyAdminsCanEditInfo !== false ? privileged : true;
    case CHANNEL_ACTIONS.EDIT_SETTINGS:
    case CHANNEL_ACTIONS.MANAGE_JOIN_REQUESTS:
      return privileged;
    case CHANNEL_ACTIONS.ADD_MEMBER:
      return settings.onlyAdminsCanAddMembers !== false ? privileged : true;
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
