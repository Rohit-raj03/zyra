import mongoose from "mongoose";
import NotificationModel from "../models/notification.model.js";
import AuditLogModel from "../models/auditLog.model.js";
import TaskModel from "../models/task.model.js";
import CommentModel from "../models/comment.model.js";
import { parsePagination } from "../utils/controller.util.js";
import { SOCKET_EVENTS } from "../socket/socket.events.js";
import { emitToUser } from "../socket/socket.service.js";

/**
 * @desc    Get current user's notifications
 * @route   GET /api/notifications
 * @access  Private
 */
export const getNotifications = async (req, res) => {
  try {
    const { pageNum, limitNum, skip } = parsePagination(req.query, 50);
    const unreadOnly =
      req.query?.unreadOnly === "true" || req.query?.panel === "true";

    const baseQuery = {
      recipient: req.user._id,
      isDeleted: { $ne: true },
    };
    const listQuery = unreadOnly ? { ...baseQuery, isRead: false } : baseQuery;

    const [rawNotifications, unreadCount, total] = await Promise.all([
      NotificationModel.find(listQuery)
        .select(
          "_id recipient sender type title message link isRead readAt relatedProject relatedTask createdAt"
        )
        .populate("sender", "name email avatar username")
        .populate("relatedProject", "name key color")
        .populate("relatedTask", "title status")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum)
        .lean(),
      NotificationModel.countDocuments({
        ...baseQuery,
        isRead: false,
      }),
      NotificationModel.countDocuments(listQuery),
    ]);

    const notifications = (rawNotifications || []).map((n) => ({
      ...n,
      id: n.id || n._id,
    }));

    return res.status(200).json({
      success: true,
      count: notifications.length,
      unreadCount,
      notifications,
      data: notifications,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.max(1, Math.ceil(total / limitNum)),
      },
    });
  } catch (error) {
    console.error("getNotifications error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error fetching notifications",
    });
  }
};

/**
 * @desc    Get current member's personalized notification & activity logs
 * @route   GET /api/notifications/logs
 * @access  Private
 */
export const getMemberPersonalizedLogs = async (req, res) => {
  try {
    const userId = req.user._id;
    const { pageNum, limitNum, skip } = parsePagination(req.query, 50);
    const fetchWindow = Math.min(100, skip + limitNum);
    const notifLimit = Math.max(25, fetchWindow);
    const taskLimit = Math.max(20, fetchWindow);
    const commentLimit = Math.max(15, fetchWindow);
    const auditLimit = Math.max(15, fetchWindow);

    const [notifications, recentTasks, recentComments, deletionLogs] =
      await Promise.all([
        NotificationModel.find({
          recipient: userId,
          isDeleted: { $ne: true },
        })
          .select(
            "_id type title message sender link isRead relatedProject relatedTask createdAt"
          )
          .populate("sender", "name email avatar username")
          .populate("relatedProject", "name key color")
          .populate("relatedTask", "title status")
          .sort({ createdAt: -1 })
          .limit(notifLimit)
          .lean(),
        TaskModel.find({
          $or: [{ creator: userId }, { assignees: userId }],
        })
          .select("_id title status creator project projectName updatedAt createdAt")
          .populate("project", "name key color")
          .populate("creator", "name email avatar username")
          .sort({ updatedAt: -1 })
          .limit(taskLimit)
          .lean(),
        CommentModel.find({ author: userId })
          .select("_id content task project createdAt")
          .populate("task", "title status")
          .populate("project", "name key color")
          .sort({ createdAt: -1 })
          .limit(commentLimit)
          .lean(),
        AuditLogModel.find({ deletedBy: userId })
          .select(
            "_id taskTitle projectName reason deletedByName deletedByEmail timestamp createdAt"
          )
          .sort({ createdAt: -1 })
          .limit(auditLimit)
          .lean(),
      ]);

    const logs = [];

    for (const n of notifications) {
      const relatedTaskId = n.relatedTask?._id || n.relatedTask;
      logs.push({
        id: `notif-${n._id}`,
        source: "notification",
        category: n.type || "general",
        title: n.title,
        message: n.message,
        actor: n.sender || null,
        link: n.link || (relatedTaskId ? `/tasks/${relatedTaskId}` : ""),
        projectName: n.relatedProject?.name || "",
        taskTitle: n.relatedTask?.title || "",
        isRead: Boolean(n.isRead),
        timestamp: n.createdAt,
      });
    }

    for (const t of recentTasks) {
      const isCreator =
        (t.creator?._id || t.creator)?.toString() === userId.toString();
      logs.push({
        id: `task-${t._id}-${new Date(t.updatedAt || t.createdAt).getTime()}`,
        source: "task",
        category: isCreator ? "task_created" : "task_assigned",
        title: isCreator ? "Task Created / Updated" : "Assigned Task Activity",
        message: `"${t.title}" (${t.status || "TODO"})${
          t.project?.name ? ` in ${t.project.name}` : ""
        }`,
        actor: t.creator || null,
        link: `/tasks/${t._id}`,
        projectName: t.project?.name || t.projectName || "",
        taskTitle: t.title,
        isRead: true,
        timestamp: t.updatedAt || t.createdAt,
      });
    }

    for (const c of recentComments) {
      logs.push({
        id: `comment-${c._id}`,
        source: "comment",
        category: "comment",
        title: "You Commented on Task",
        message: c.task?.title
          ? `On "${c.task.title}": "${(c.content || "").slice(0, 80)}${
              (c.content || "").length > 80 ? "..." : ""
            }"`
          : c.content,
        actor: {
          _id: userId,
          name: req.user.name,
          email: req.user.email,
          avatar: req.user.avatar,
        },
        link: c.task?._id ? `/tasks/${c.task._id}` : "",
        projectName: c.project?.name || "",
        taskTitle: c.task?.title || "",
        isRead: true,
        timestamp: c.createdAt,
      });
    }

    for (const d of deletionLogs) {
      logs.push({
        id: `audit-${d._id}`,
        source: "audit",
        category: "task_deleted",
        title: "Task Deleted",
        message: `Deleted "${d.taskTitle}"${
          d.projectName ? ` (${d.projectName})` : ""
        } — ${d.reason}`,
        actor: {
          _id: userId,
          name: d.deletedByName || req.user.name,
          email: d.deletedByEmail || req.user.email,
          avatar: req.user.avatar,
        },
        link: "",
        projectName: d.projectName || "",
        taskTitle: d.taskTitle,
        isRead: true,
        timestamp: d.timestamp || d.createdAt,
      });
    }

    logs.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    const total = logs.length;
    const trimmedLogs = logs.slice(skip, skip + limitNum);

    return res.status(200).json({
      success: true,
      count: trimmedLogs.length,
      logs: trimmedLogs,
      data: trimmedLogs,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.max(1, Math.ceil(total / limitNum)),
      },
    });
  } catch (error) {
    console.error("getMemberPersonalizedLogs error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error fetching personalized member logs",
    });
  }
};

/**
 * @desc    Mark a notification as read
 * @route   PATCH /api/notifications/:id/read
 * @access  Private
 */
export const markNotificationAsRead = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid notification ID format",
      });
    }

    const notification = await NotificationModel.findOneAndUpdate(
      { _id: id, recipient: req.user._id, isDeleted: { $ne: true } },
      { $set: { isRead: true, readAt: new Date() } },
      { new: true }
    );

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: "Notification not found",
      });
    }

    emitToUser(req.user._id, SOCKET_EVENTS.NOTIFICATION_READ, { id });

    return res.status(200).json({
      success: true,
      notification,
      data: notification,
    });
  } catch (error) {
    console.error("markNotificationAsRead error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error marking notification as read",
    });
  }
};

/**
 * @desc    Mark all user's notifications as read
 * @route   PATCH /api/notifications/read-all
 * @access  Private
 */
export const markAllNotificationsAsRead = async (req, res) => {
  try {
    await NotificationModel.updateMany(
      { recipient: req.user._id, isRead: false, isDeleted: { $ne: true } },
      { $set: { isRead: true, readAt: new Date() } }
    );

    emitToUser(req.user._id, SOCKET_EVENTS.NOTIFICATION_READ_ALL, {
      readAt: new Date().toISOString(),
    });

    return res.status(200).json({
      success: true,
      message: "All notifications marked as read",
    });
  } catch (error) {
    console.error("markAllNotificationsAsRead error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error marking all notifications as read",
    });
  }
};

/**
 * @desc    Soft-delete / dismiss a notification so it never returns
 * @route   DELETE /api/notifications/:id
 * @access  Private
 */
export const dismissNotification = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid notification ID format",
      });
    }

    const notification = await NotificationModel.findOneAndUpdate(
      { _id: id, recipient: req.user._id, isDeleted: { $ne: true } },
      { $set: { isDeleted: true } },
      { new: true }
    );

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: "Notification not found",
      });
    }

    const unreadCount = await NotificationModel.countDocuments({
      recipient: req.user._id,
      isDeleted: { $ne: true },
      isRead: false,
    });

    emitToUser(req.user._id, SOCKET_EVENTS.NOTIFICATION_DELETED, {
      id,
      unreadCount,
    });

    return res.status(200).json({
      success: true,
      id,
      unreadCount,
      message: "Notification dismissed",
    });
  } catch (error) {
    console.error("dismissNotification error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error dismissing notification",
    });
  }
};
