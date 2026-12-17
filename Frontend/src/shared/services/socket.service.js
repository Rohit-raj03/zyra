import { io } from "socket.io-client";
import { env } from "../../config/env.js";
import { onSessionReset } from "../api/sessionEvents.js";
import { SOCKET_EVENTS } from "../constants/socketEvents.js";

const getSocketServerUrl = () => {
  if (env.SOCKET_URL) return env.SOCKET_URL;
  const apiBase = String(env.API_BASE_URL || "").trim();
  if (/^https?:\/\//i.test(apiBase)) {
    return apiBase.replace(/\/api\/?$/, "");
  }
  return undefined;
};

let socketInstance = null;
let currentToken = null;
let isRefreshingAuth = false;
const connectionListeners = new Set();
const eventListeners = new Map(); // event -> Set<handler>

const notifyConnectionState = (connected) => {
  connectionListeners.forEach((listener) => {
    try {
      listener(connected);
    } catch {
      // Ignore listener errors
    }
  });
};

export const onSocketConnectionChange = (listener) => {
  if (typeof listener !== "function") return () => {};
  connectionListeners.add(listener);
  listener(Boolean(socketInstance?.connected));
  return () => {
    connectionListeners.delete(listener);
  };
};

export const getSocket = () => socketInstance;

export const isSocketConnected = () => Boolean(socketInstance?.connected);

export const connectSocket = (token, { onTokenExpired } = {}) => {
  if (!token || typeof token !== "string") return null;

  if (socketInstance && currentToken === token) {
    if (!socketInstance.connected) {
      socketInstance.connect();
    }
    return socketInstance;
  }

  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }

  currentToken = token;
  const serverUrl = getSocketServerUrl();

  socketInstance = io(serverUrl, {
    auth: { token },
    withCredentials: true,
    transports: ["websocket", "polling"],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 15000,
    timeout: 20000,
  });

  socketInstance.on("connect", () => {
    notifyConnectionState(true);
  });

  // Bind any handlers registered before socketInstance was created (e.g. lazy-loaded routes)
  for (const [event, handlers] of eventListeners.entries()) {
    for (const handler of handlers) {
      socketInstance.on(event, handler);
    }
  }

  socketInstance.on("disconnect", () => {
    notifyConnectionState(false);
  });

  socketInstance.on("connect_error", async (err) => {
    notifyConnectionState(false);
    const msg = String(err?.message || "").toLowerCase();
    if (
      (msg.includes("token") || msg.includes("authentication")) &&
      typeof onTokenExpired === "function" &&
      !isRefreshingAuth
    ) {
      isRefreshingAuth = true;
      try {
        const freshToken = await onTokenExpired();
        if (freshToken && socketInstance) {
          currentToken = freshToken;
          socketInstance.auth = { token: freshToken };
          socketInstance.connect();
        }
      } catch {
        // Handled by session termination
      } finally {
        isRefreshingAuth = false;
      }
    }
  });

  return socketInstance;
};

export const disconnectSocket = () => {
  currentToken = null;
  if (socketInstance) {
    socketInstance.removeAllListeners();
    socketInstance.disconnect();
    socketInstance = null;
  }
  notifyConnectionState(false);
};

export const onSocketEvent = (event, handler) => {
  if (!event || typeof handler !== "function") {
    return () => {};
  }

  let handlers = eventListeners.get(event);
  if (!handlers) {
    handlers = new Set();
    eventListeners.set(event, handlers);
  }
  handlers.add(handler);

  if (socketInstance) {
    socketInstance.on(event, handler);
  }

  return () => {
    handlers.delete(handler);
    if (handlers.size === 0) {
      eventListeners.delete(event);
    }
    socketInstance?.off(event, handler);
  };
};

export const emitSocketEvent = (event, payload, ack) => {
  if (!socketInstance || !socketInstance.connected) return false;
  if (typeof ack === "function") {
    socketInstance.emit(event, payload, ack);
  } else {
    socketInstance.emit(event, payload);
  }
  return true;
};

export const joinProjectRoom = (projectId, ack) =>
  emitSocketEvent(SOCKET_EVENTS.PROJECT_JOIN, { projectId }, ack);

export const leaveProjectRoom = (projectId, ack) =>
  emitSocketEvent(SOCKET_EVENTS.PROJECT_LEAVE, { projectId }, ack);

export const joinTaskRoom = (taskId, ack) =>
  emitSocketEvent(SOCKET_EVENTS.TASK_JOIN, { taskId }, ack);

export const leaveTaskRoom = (taskId, ack) =>
  emitSocketEvent(SOCKET_EVENTS.TASK_LEAVE, { taskId }, ack);

// Automatically disconnect socket on logout or 401 session termination
onSessionReset(() => {
  disconnectSocket();
});

export default {
  connectSocket,
  disconnectSocket,
  getSocket,
  isSocketConnected,
  onSocketConnectionChange,
  onSocketEvent,
  emitSocketEvent,
  joinProjectRoom,
  leaveProjectRoom,
  joinTaskRoom,
  leaveTaskRoom,
};
