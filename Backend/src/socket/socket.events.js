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
});

export const ROOMS = Object.freeze({
  user: (userId) => `user:${String(userId)}`,
  project: (projectId) => `project:${String(projectId)}`,
  task: (taskId) => `task:${String(taskId)}`,
  document: (docId) => `document:${String(docId)}`,
});

export default SOCKET_EVENTS;
