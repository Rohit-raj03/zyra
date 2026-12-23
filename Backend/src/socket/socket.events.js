export const SOCKET_EVENTS = Object.freeze({
  // Connection & Presence
  CONNECTION: "connection",
  DISCONNECT: "disconnect",
  PRESENCE_UPDATE: "presence:update",
  PRESENCE_LIST: "presence:list",
  PRESENCE_PING: "presence:ping",
  PRESENCE_STATUS: "presence:status",
  PROJECT_PRESENCE: "project:presence",

  // Rooms
  PROJECT_JOIN: "project:join",
  PROJECT_LEAVE: "project:leave",
  TASK_JOIN: "task:join",
  TASK_LEAVE: "task:leave",
  DOCUMENT_JOIN: "document:join",
  DOCUMENT_LEAVE: "document:leave",
  CHANNEL_JOIN: "channel:join",
  CHANNEL_LEAVE: "channel:leave",

  // Notifications
  NOTIFICATION_NEW: "notification:new",
  NOTIFICATION_READ: "notification:read",
  NOTIFICATION_READ_ALL: "notification:read_all",
  NOTIFICATION_DELETED: "notification:deleted",
  NOTIFICATION_UNREAD_COUNT: "notification:unread_count",

  // Tasks
  TASK_CREATED: "task:created",
  TASK_UPDATED: "task:updated",
  TASK_DELETED: "task:deleted",
  TASK_COMMENT_ADDED: "task:comment_added",

  // Meetings
  MEETING_CREATED: "meeting:created",
  MEETING_UPDATED: "meeting:updated",
  MEETING_DELETED: "meeting:deleted",

  // Direct Calls (1:1 Google Meet)
  CALL_INCOMING: "incoming-call",
  CALL_ACCEPT: "call:accept",
  CALL_DECLINE: "call:decline",
  CALL_CANCEL: "call:cancel",
  CALL_MISSED: "call:missed",

  // Projects
  PROJECT_CREATED: "project:created",
  PROJECT_UPDATED: "project:updated",
  PROJECT_DELETED: "project:deleted",
  PROJECT_MEMBER_ADDED: "project:member_added",
  PROJECT_MEMBER_REMOVED: "project:member_removed",

  // Team / Account
  TEAM_MEMBER_UPDATED: "team:member_updated",
  TEAM_ROLE_UPDATED: "team:role_updated",
  TEAM_INVITATION_ACCEPTED: "team:invitation_accepted",

  // Documents / Files
  DOCUMENT_SHARED: "document:shared",
  DOCUMENT_UPDATED: "document:updated",

  // Messaging & Typing
  MESSAGE_NEW: "message:new",
  MESSAGE_UPDATED: "message:updated",
  MESSAGE_DELETED: "message:deleted",
  MESSAGE_REACTION: "message:reaction",
  MESSAGE_DELIVERED: "message:delivered",
  MESSAGE_READ: "message:read",
  TYPING_START: "typing:start",
  TYPING_STOP: "typing:stop",

  // Channels (WhatsApp-group style)
  CHANNEL_UPDATED: "channel:updated",
  CHANNEL_DELETED: "channel:deleted",
  CHANNEL_SETTINGS_CHANGED: "channel:settings-changed",
  CHANNEL_MEMBER_ADDED: "member:added",
  CHANNEL_MEMBER_REMOVED: "member:removed",
  CHANNEL_MEMBER_ROLE_CHANGED: "member:role-changed",
  CHANNEL_JOIN_REQUEST: "channel:join-request",
  CHANNEL_MESSAGE_SEND: "channel:message:send",
});

export const ROOMS = Object.freeze({
  user: (userId) => `user:${String(userId)}`,
  project: (projectId) => `project:${String(projectId)}`,
  task: (taskId) => `task:${String(taskId)}`,
  document: (docId) => `document:${String(docId)}`,
  channel: (channelId) => `channel:${String(channelId)}`,
});

export default SOCKET_EVENTS;
