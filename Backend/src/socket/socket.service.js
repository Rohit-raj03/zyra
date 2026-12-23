import { Server } from "socket.io";
import { isOriginAllowed } from "../utils/origin.util.js";
import { createSocketAuthMiddleware } from "./socket.auth.js";
import { createPresenceManager } from "./socket.presence.js";
import { createSocketRateLimiter } from "./socket.rateLimit.js";
import { registerSocketHandlers } from "./socket.handlers.js";
import { ROOMS, SOCKET_EVENTS } from "./socket.events.js";
import MessageModel from "../models/message.model.js";
import ChannelMemberModel from "../models/channelMember.model.js";
import ChannelModel from "../models/channel.model.js";

let ioInstance = null;
const presenceManager = createPresenceManager();
const rateLimiter = createSocketRateLimiter();

/**
 * Initialize Socket.IO server attached to the existing Express HTTP server.
 */
export const initSocketServer = (httpServer, options = {}) => {
  if (ioInstance) return ioInstance;

  const io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (isOriginAllowed(origin)) {
          return callback(null, true);
        }
        return callback(new Error(`Socket.IO CORS blocked for origin: ${origin}`));
      },
      credentials: true,
      methods: ["GET", "POST"],
    },
    transports: ["websocket", "polling"],
    pingInterval: 25000,
    pingTimeout: 20000,
    allowEIO3: false,
    ...options,
  });

  io.use(createSocketAuthMiddleware(options.authOptions));

  io.on(SOCKET_EVENTS.CONNECTION, async (socket) => {
    const userId = socket.userId;
    await socket.join(ROOMS.user(userId));

    // Join a room for every channel this user belongs to (both ChannelMember and legacy Channel.members)
    try {
      const [memberRows, legacyChannels] = await Promise.all([
        ChannelMemberModel.find({ userId }).select("channelId").lean(),
        ChannelModel.find({ members: userId }).select("_id").lean(),
      ]);
      const channelIds = new Set([
        ...memberRows.map((m) => String(m.channelId)),
        ...legacyChannels.map((c) => String(c._id)),
      ]);
      for (const cid of channelIds) {
        await socket.join(ROOMS.channel(cid));
      }
    } catch {
      // Non-blocking room hydration
    }

    const presenceState = presenceManager.addConnection(userId, socket.id);

    // Send current online users snapshot to newly connected client
    socket.emit(SOCKET_EVENTS.PRESENCE_LIST, {
      users: presenceManager.getOnlineUsers(),
    });

    if (presenceState.statusChanged) {
      socket.broadcast.emit(SOCKET_EVENTS.PRESENCE_UPDATE, {
        userId,
        online: presenceState.online,
        status: presenceState.status,
        lastSeen: presenceState.lastSeen,
      });
    }

    // Mark undelivered DMs to this user as delivered and notify senders
    try {
      const pendingSenders = await MessageModel.distinct("sender", {
        threadType: "dm",
        recipient: userId,
        deliveredAt: null,
      });
      if (pendingSenders.length > 0) {
        const deliveredAt = new Date();
        await MessageModel.updateMany(
          { threadType: "dm", recipient: userId, deliveredAt: null },
          { $set: { deliveredAt } },
        );
        for (const senderId of pendingSenders) {
          emitToUser(senderId, SOCKET_EVENTS.MESSAGE_DELIVERED, {
            threadType: "dm",
            targetId: String(userId),
            deliveredAt: deliveredAt.toISOString(),
          });
        }
      }
    } catch {
      // Non-blocking delivery receipt sync
    }

    registerSocketHandlers({
      io,
      socket,
      presence: presenceManager,
      rateLimiter,
    });

    socket.on(SOCKET_EVENTS.DISCONNECT, () => {
      rateLimiter.clearSocket(socket.id);
      const disconnectState = presenceManager.removeConnection(userId, socket.id);
      if (disconnectState.statusChanged) {
        io.emit(SOCKET_EVENTS.PRESENCE_UPDATE, {
          userId,
          online: false,
          lastSeen: disconnectState.lastSeen,
        });
      }
    });
  });

  ioInstance = io;
  return ioInstance;
};

export const getIO = () => ioInstance;

export const getPresenceManager = () => presenceManager;

export const closeSocketServer = async () => {
  if (!ioInstance) return;
  const target = ioInstance;
  ioInstance = null;
  await new Promise((resolve) => {
    target.close(() => resolve());
  });
};

export const emitToUser = (userId, event, payload) => {
  if (!ioInstance || !userId) return false;
  ioInstance.to(ROOMS.user(userId)).emit(event, payload);
  return true;
};

export const emitToUsers = (userIds = [], event, payload, excludeUserId = null) => {
  if (!ioInstance || !Array.isArray(userIds)) return 0;
  const exclude = excludeUserId ? String(excludeUserId) : null;
  const unique = [...new Set(userIds.map((id) => String(id)).filter(Boolean))].filter(
    (id) => id !== exclude,
  );
  for (const id of unique) {
    ioInstance.to(ROOMS.user(id)).emit(event, payload);
  }
  return unique.length;
};

export const emitToProject = (projectId, event, payload) => {
  if (!ioInstance || !projectId) return false;
  ioInstance.to(ROOMS.project(projectId)).emit(event, payload);
  return true;
};

export const emitToTask = (taskId, event, payload) => {
  if (!ioInstance || !taskId) return false;
  ioInstance.to(ROOMS.task(taskId)).emit(event, payload);
  return true;
};

export const emitToChannel = (channelId, event, payload) => {
  if (!ioInstance || !channelId) return false;
  ioInstance.to(ROOMS.channel(channelId)).emit(event, payload);
  return true;
};

export const joinUserToChannelRoom = async (userId, channelId) => {
  if (!ioInstance || !userId || !channelId) return false;
  ioInstance.in(ROOMS.user(userId)).socketsJoin(ROOMS.channel(channelId));
  return true;
};

export const removeUserFromChannelRoom = async (userId, channelId) => {
  if (!ioInstance || !userId || !channelId) return false;
  ioInstance.in(ROOMS.user(userId)).socketsLeave(ROOMS.channel(channelId));
  return true;
};

export default {
  initSocketServer,
  getIO,
  getPresenceManager,
  closeSocketServer,
  emitToUser,
  emitToUsers,
  emitToProject,
  emitToTask,
  emitToChannel,
  joinUserToChannelRoom,
  removeUserFromChannelRoom,
};
