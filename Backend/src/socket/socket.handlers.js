import mongoose from "mongoose";
import ProjectModel from "../models/project.model.js";
import TaskModel from "../models/task.model.js";
import { ROOMS, SOCKET_EVENTS } from "./socket.events.js";

const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(String(id || ""));

export const isUserAuthorizedForProject = (project, user) => {
  if (!project || !user) return false;
  if (String(user.role || "").toLowerCase() === "admin") return true;

  const userId = String(user._id || user.id);
  if (project.owner && String(project.owner) === userId) return true;
  if (project.manager && String(project.manager) === userId) return true;

  if (Array.isArray(project.members)) {
    return project.members.some((m) => {
      const memberId = m?.user?._id || m?.user || m?._id || m;
      return String(memberId) === userId;
    });
  }
  return false;
};

export const isUserAuthorizedForTask = async (task, user, projectModel = ProjectModel) => {
  if (!task || !user) return false;
  if (String(user.role || "").toLowerCase() === "admin") return true;

  const userId = String(user._id || user.id);
  if (task.creator && String(task.creator) === userId) return true;
  if (
    Array.isArray(task.assignees) &&
    task.assignees.some((a) => String(a?._id || a) === userId)
  ) {
    return true;
  }

  if (task.project) {
    const project = await projectModel
      .findById(task.project)
      .select("owner manager members")
      .lean();
    return isUserAuthorizedForProject(project, user);
  }
  return false;
};

/**
 * Register socket room and activity event handlers for an authenticated socket.
 */
export const registerSocketHandlers = ({
  io,
  socket,
  presence,
  rateLimiter,
  projectModel = ProjectModel,
  taskModel = TaskModel,
}) => {
  const userId = socket.userId;

  socket.on(SOCKET_EVENTS.PROJECT_JOIN, async (payload = {}, ack) => {
    const reply = typeof ack === "function" ? ack : () => {};
    if (!rateLimiter.allow(socket.id, SOCKET_EVENTS.PROJECT_JOIN)) {
      return reply({ ok: false, error: "Rate limit exceeded" });
    }

    const projectId = typeof payload === "string" ? payload : payload?.projectId;
    if (!isValidObjectId(projectId)) {
      return reply({ ok: false, error: "Invalid project ID" });
    }

    try {
      const project = await projectModel
        .findById(projectId)
        .select("owner manager members")
        .lean();
      if (!project) {
        return reply({ ok: false, error: "Project not found" });
      }
      if (!isUserAuthorizedForProject(project, socket.user)) {
        return reply({ ok: false, error: "Forbidden: Not a project member" });
      }

      const room = ROOMS.project(projectId);
      await socket.join(room);
      const onlineUserIds = presence.joinProject(projectId, userId);

      io.to(room).emit(SOCKET_EVENTS.PROJECT_PRESENCE, {
        projectId: String(projectId),
        onlineUserIds,
      });

      return reply({ ok: true, room, onlineUserIds });
    } catch (err) {
      return reply({ ok: false, error: "Failed to join project room" });
    }
  });

  socket.on(SOCKET_EVENTS.PROJECT_LEAVE, async (payload = {}, ack) => {
    const reply = typeof ack === "function" ? ack : () => {};
    const projectId = typeof payload === "string" ? payload : payload?.projectId;
    if (!projectId) return reply({ ok: false, error: "Project ID required" });

    const room = ROOMS.project(projectId);
    await socket.leave(room);
    const onlineUserIds = presence.leaveProject(projectId, userId);
    io.to(room).emit(SOCKET_EVENTS.PROJECT_PRESENCE, {
      projectId: String(projectId),
      onlineUserIds,
    });
    return reply({ ok: true });
  });

  socket.on(SOCKET_EVENTS.TASK_JOIN, async (payload = {}, ack) => {
    const reply = typeof ack === "function" ? ack : () => {};
    if (!rateLimiter.allow(socket.id, SOCKET_EVENTS.TASK_JOIN)) {
      return reply({ ok: false, error: "Rate limit exceeded" });
    }

    const taskId = typeof payload === "string" ? payload : payload?.taskId;
    if (!isValidObjectId(taskId)) {
      return reply({ ok: false, error: "Invalid task ID" });
    }

    try {
      const task = await taskModel
        .findById(taskId)
        .select("creator assignees project")
        .lean();
      if (!task) {
        return reply({ ok: false, error: "Task not found" });
      }
      const allowed = await isUserAuthorizedForTask(task, socket.user, projectModel);
      if (!allowed) {
        return reply({ ok: false, error: "Forbidden: Not authorized for task" });
      }

      const room = ROOMS.task(taskId);
      await socket.join(room);
      return reply({ ok: true, room });
    } catch (err) {
      return reply({ ok: false, error: "Failed to join task room" });
    }
  });

  socket.on(SOCKET_EVENTS.TASK_LEAVE, async (payload = {}, ack) => {
    const reply = typeof ack === "function" ? ack : () => {};
    const taskId = typeof payload === "string" ? payload : payload?.taskId;
    if (!taskId) return reply({ ok: false, error: "Task ID required" });
    await socket.leave(ROOMS.task(taskId));
    return reply({ ok: true });
  });

  socket.on(SOCKET_EVENTS.DOCUMENT_JOIN, async (payload = {}, ack) => {
    const reply = typeof ack === "function" ? ack : () => {};
    if (!rateLimiter.allow(socket.id, SOCKET_EVENTS.DOCUMENT_JOIN)) {
      return reply({ ok: false, error: "Rate limit exceeded" });
    }
    const documentId = typeof payload === "string" ? payload : payload?.documentId;
    const projectId = payload?.projectId;
    if (!documentId) {
      return reply({ ok: false, error: "Document ID required" });
    }

    if (projectId && isValidObjectId(projectId)) {
      const project = await projectModel
        .findById(projectId)
        .select("owner manager members")
        .lean();
      if (!isUserAuthorizedForProject(project, socket.user)) {
        return reply({ ok: false, error: "Forbidden: Not authorized for document" });
      }
    }

    const room = ROOMS.document(documentId);
    await socket.join(room);
    return reply({ ok: true, room });
  });

  socket.on(SOCKET_EVENTS.DOCUMENT_LEAVE, async (payload = {}, ack) => {
    const reply = typeof ack === "function" ? ack : () => {};
    const documentId = typeof payload === "string" ? payload : payload?.documentId;
    if (!documentId) return reply({ ok: false, error: "Document ID required" });
    await socket.leave(ROOMS.document(documentId));
    return reply({ ok: true });
  });

  const handleTyping = (event) => (payload = {}) => {
    if (!rateLimiter.allow(socket.id, "typing")) return;
    const { projectId, taskId, channelId, receiverId } = payload || {};
    const typingPayload = {
      userId,
      userName: socket.user?.name || "Someone",
      projectId: projectId ? String(projectId) : undefined,
      taskId: taskId ? String(taskId) : undefined,
      channelId: channelId ? String(channelId) : undefined,
      timestamp: new Date().toISOString(),
    };

    if (receiverId && isValidObjectId(receiverId)) {
      socket.to(ROOMS.user(receiverId)).emit(event, typingPayload);
    } else if (taskId && isValidObjectId(taskId)) {
      socket.to(ROOMS.task(taskId)).emit(event, typingPayload);
    } else if (projectId && isValidObjectId(projectId)) {
      socket.to(ROOMS.project(projectId)).emit(event, typingPayload);
    }
  };

  socket.on(SOCKET_EVENTS.TYPING_START, handleTyping(SOCKET_EVENTS.TYPING_START));
  socket.on(SOCKET_EVENTS.TYPING_STOP, handleTyping(SOCKET_EVENTS.TYPING_STOP));

  socket.on(SOCKET_EVENTS.PRESENCE_PING, (ack) => {
    if (!rateLimiter.allow(socket.id, SOCKET_EVENTS.PRESENCE_PING)) {
      if (typeof ack === "function") ack({ ok: false });
      return;
    }
    const lastSeen = presence.touchActivity(userId);
    if (typeof ack === "function") {
      ack({ ok: true, userId, lastSeen });
    }
  });

  socket.on(SOCKET_EVENTS.PRESENCE_LIST, (ack) => {
    const users = presence.getOnlineUsers();
    if (typeof ack === "function") {
      ack({ ok: true, users });
    } else {
      socket.emit(SOCKET_EVENTS.PRESENCE_LIST, { users });
    }
  });

  socket.on(SOCKET_EVENTS.PRESENCE_STATUS, (payload = {}, ack) => {
    if (!rateLimiter.allow(socket.id, SOCKET_EVENTS.PRESENCE_STATUS)) {
      if (typeof ack === "function") ack({ ok: false, error: "Rate limit exceeded" });
      return;
    }
    const next = presence.setStatus(userId, payload?.status);
    io.emit(SOCKET_EVENTS.PRESENCE_UPDATE, next);
    if (typeof ack === "function") {
      ack({ ok: true, ...next });
    }
  });
};

export default registerSocketHandlers;
