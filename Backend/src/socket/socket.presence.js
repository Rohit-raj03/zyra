const VALID_PRESENCE_STATUSES = new Set(["online", "idle", "dnd", "invisible"]);

/**
 * Multi-tab / multi-device user presence tracker.
 * Tracks active socket IDs per userId so closing one tab does not mark the user offline
 * while another tab remains connected.
 */
export const createPresenceManager = () => {
  const userSockets = new Map(); // userId -> Set<socketId>
  const lastSeenMap = new Map(); // userId -> ISO timestamp
  const statusMap = new Map(); // userId -> "online" | "idle" | "dnd" | "invisible"
  const projectMembersOnline = new Map(); // projectId -> Set<userId>

  const addConnection = (userId, socketId) => {
    const id = String(userId);
    let set = userSockets.get(id);
    const wasOffline = !set || set.size === 0;
    if (!set) {
      set = new Set();
      userSockets.set(id, set);
    }
    set.add(socketId);
    lastSeenMap.set(id, new Date().toISOString());
    const status = statusMap.get(id) || "online";
    return {
      userId: id,
      statusChanged: wasOffline && status !== "invisible",
      online: status !== "invisible",
      status,
      connectionCount: set.size,
      lastSeen: lastSeenMap.get(id),
    };
  };

  const removeConnection = (userId, socketId) => {
    const id = String(userId);
    const set = userSockets.get(id);
    if (!set) {
      return {
        userId: id,
        statusChanged: false,
        online: false,
        connectionCount: 0,
        lastSeen: lastSeenMap.get(id) || new Date().toISOString(),
      };
    }

    set.delete(socketId);
    const now = new Date().toISOString();
    lastSeenMap.set(id, now);

    if (set.size === 0) {
      userSockets.delete(id);
      for (const membersSet of projectMembersOnline.values()) {
        membersSet.delete(id);
      }
      return {
        userId: id,
        statusChanged: true,
        online: false,
        connectionCount: 0,
        lastSeen: now,
      };
    }

    return {
      userId: id,
      statusChanged: false,
      online: true,
      connectionCount: set.size,
      lastSeen: now,
    };
  };

  const touchActivity = (userId) => {
    const id = String(userId);
    const now = new Date().toISOString();
    lastSeenMap.set(id, now);
    return now;
  };

  const joinProject = (projectId, userId) => {
    const pId = String(projectId);
    const uId = String(userId);
    let set = projectMembersOnline.get(pId);
    if (!set) {
      set = new Set();
      projectMembersOnline.set(pId, set);
    }
    set.add(uId);
    return [...set];
  };

  const leaveProject = (projectId, userId) => {
    const pId = String(projectId);
    const uId = String(userId);
    const set = projectMembersOnline.get(pId);
    if (!set) return [];
    if (!userSockets.has(uId)) {
      set.delete(uId);
    }
    return [...set];
  };

  const isOnline = (userId) => {
    const set = userSockets.get(String(userId));
    return Boolean(set && set.size > 0);
  };

  const setStatus = (userId, rawStatus) => {
    const id = String(userId);
    const status = VALID_PRESENCE_STATUSES.has(rawStatus) ? rawStatus : "online";
    statusMap.set(id, status);
    const now = new Date().toISOString();
    lastSeenMap.set(id, now);
    const connected = Boolean(userSockets.get(id)?.size);
    return {
      userId: id,
      online: connected && status !== "invisible",
      status,
      lastSeen: now,
    };
  };

  const getStatus = (userId) => statusMap.get(String(userId)) || "online";

  const getOnlineUsers = () => {
    return [...userSockets.keys()]
      .filter((userId) => (statusMap.get(userId) || "online") !== "invisible")
      .map((userId) => ({
        userId,
        online: true,
        status: statusMap.get(userId) || "online",
        lastSeen: lastSeenMap.get(userId) || null,
      }));
  };

  const getProjectOnlineUsers = (projectId) => {
    const set = projectMembersOnline.get(String(projectId));
    return set ? [...set] : [];
  };

  const getLastSeen = (userId) => lastSeenMap.get(String(userId)) || null;

  return {
    addConnection,
    removeConnection,
    touchActivity,
    setStatus,
    getStatus,
    joinProject,
    leaveProject,
    isOnline,
    getOnlineUsers,
    getProjectOnlineUsers,
    getLastSeen,
  };
};

export default createPresenceManager;
