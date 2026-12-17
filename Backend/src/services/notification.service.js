import NotificationModel from "../models/notification.model.js";
import { SOCKET_EVENTS } from "../socket/socket.events.js";
import { emitToUser } from "../socket/socket.service.js";

/**
 * Persist a notification in MongoDB first, then emit it via Socket.IO
 * to the recipient's authenticated user room.
 */
export const createAndEmitNotification = async (payload) => {
  if (!payload?.recipient) return null;

  const created = await NotificationModel.create(payload);
  const populated = await NotificationModel.findById(created._id)
    .populate("sender", "name email avatar username")
    .populate("relatedProject", "name key color")
    .populate("relatedTask", "title status")
    .lean();

  const serialized = populated
    ? { ...populated, id: populated._id }
    : { ...created.toObject(), id: created._id };

  emitToUser(payload.recipient, SOCKET_EVENTS.NOTIFICATION_NEW, serialized);
  return serialized;
};

/**
 * Persist multiple notifications in MongoDB and emit each to its recipient.
 */
export const createAndEmitNotifications = async (payloads = []) => {
  const validPayloads = (payloads || []).filter((p) => p && p.recipient);
  if (validPayloads.length === 0) return [];

  const createdDocs = await NotificationModel.insertMany(validPayloads);
  const ids = createdDocs.map((d) => d._id);

  const populatedDocs = await NotificationModel.find({ _id: { $in: ids } })
    .populate("sender", "name email avatar username")
    .populate("relatedProject", "name key color")
    .populate("relatedTask", "title status")
    .lean();

  const serializedList = populatedDocs.map((doc) => ({
    ...doc,
    id: doc._id,
  }));

  for (const notif of serializedList) {
    emitToUser(notif.recipient, SOCKET_EVENTS.NOTIFICATION_NEW, notif);
  }

  return serializedList;
};

export default {
  createAndEmitNotification,
  createAndEmitNotifications,
};
