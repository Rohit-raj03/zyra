import ProjectModel from "../models/project.model.js";
import TaskModel from "../models/task.model.js";
import UserModel from "../models/user.model.js";
import NotificationModel from "../models/notification.model.js";
import TaskLogModel from "../models/taskLog.model.js";
import { escapeRegex } from "../utils/regex.util.js";
import {
  buildPersonalProjectQuery,
  buildPersonalTaskQuery,
  buildAccessibleTaskQuery,
} from "./policy.service.js";
import {
  isCompletedTaskStatus,
  getStartOfToday,
  calculateDaysOverdue,
  buildTaskVelocityBuckets,
} from "./adminMonitoring.service.js";

/**
 * Build personalized workspace dashboard summary strictly from the authenticated user's
 * own projects, tasks, notifications, and activity logs.
 * Even Admin and Manager users receive only their own personal workspace data here.
 */
export const getPersonalDashboardSummary = async (user) => {
  const userId = user?._id || user?.id;
  const todayStart = getStartOfToday();
  const todayEnd = new Date(todayStart.getTime() + 86400000);
  const upcomingCutoff = new Date(todayStart.getTime() + 14 * 86400000);

  const personalProjectQuery = buildPersonalProjectQuery(user);
  const personalTaskQuery = buildPersonalTaskQuery(user);

  const [personalProjects, personalTasks, notifications, ownTaskLogs] =
    await Promise.all([
      ProjectModel.find(personalProjectQuery)
        .select("_id name category status color themeColor createdAt")
        .sort({ updatedAt: -1 })
        .lean(),
      TaskModel.find(personalTaskQuery)
        .select(
          "_id title project projectName status priority startDate dueDate completedAt assignees creator createdAt updatedAt subtasks"
        )
        .populate("project", "name key color status")
        .populate("assignees", "name email avatar username")
        .sort({ updatedAt: -1 })
        .lean(),
      NotificationModel.find({
        recipient: userId,
        isDeleted: { $ne: true },
      })
        .select("_id type title message sender link relatedTask createdAt")
        .populate("sender", "name email avatar username")
        .sort({ createdAt: -1 })
        .limit(10)
        .lean(),
      TaskLogModel.find({ performedBy: userId })
        .select(
          "_id action taskId taskTitle details performedBy timestamp createdAt"
        )
        .populate("performedBy", "name email avatar username")
        .sort({ timestamp: -1 })
        .limit(12)
        .lean(),
    ]);

  const personalTaskIds = personalTasks.map((t) => t._id);
  const taskLogs = Array.isArray(ownTaskLogs) ? [...ownTaskLogs] : [];
  if (taskLogs.length < 12 && personalTaskIds.length > 0) {
    const remaining = 12 - taskLogs.length;
    const extraLogs = await TaskLogModel.find({
      performedBy: { $ne: userId },
      taskId: { $in: personalTaskIds },
    })
      .select("_id action taskId taskTitle details performedBy timestamp createdAt")
      .populate("performedBy", "name email avatar username")
      .sort({ timestamp: -1 })
      .limit(remaining)
      .lean();

    const seenIds = new Set(taskLogs.map((l) => l._id?.toString()));
    for (const extra of extraLogs || []) {
      const extraId = extra._id?.toString();
      if (!extraId || !seenIds.has(extraId)) {
        taskLogs.push(extra);
        if (extraId) seenIds.add(extraId);
      }
    }
  }

  const myProjectTaskMap = new Map();
  const myAssignedTasks = [];
  const tasksDueToday = [];
  const upcomingDeadlines = [];
  const myOverdueTasks = [];
  const myCompletedTasks = [];

  for (const task of personalTasks) {
    const pid = (task.project?._id || task.project)?.toString();
    const done = isCompletedTaskStatus(task.status);

    if (pid) {
      if (!myProjectTaskMap.has(pid)) {
        myProjectTaskMap.set(pid, { total: 0, completed: 0, pending: 0 });
      }
      const pStat = myProjectTaskMap.get(pid);
      pStat.total += 1;
      if (done) pStat.completed += 1;
      else pStat.pending += 1;
    }

    const isAssignedToMe = (task.assignees || []).some(
      (a) => (a?._id || a)?.toString() === userId.toString()
    );
    if (isAssignedToMe) {
      myAssignedTasks.push(task);
    }

    if (done) {
      myCompletedTasks.push(task);
      continue;
    }

    if (task.dueDate) {
      const due = new Date(task.dueDate);
      if (!Number.isNaN(due.getTime())) {
        const overdueDays = calculateDaysOverdue(due, todayStart);
        if (overdueDays > 0) {
          myOverdueTasks.push({
            ...task,
            id: task._id,
            daysOverdue: overdueDays,
            projectName: task.project?.name || task.projectName || "Individual Task",
          });
        } else if (due >= todayStart && due < todayEnd) {
          tasksDueToday.push({
            ...task,
            id: task._id,
            projectName: task.project?.name || task.projectName || "Individual Task",
          });
        } else if (due >= todayEnd && due <= upcomingCutoff) {
          upcomingDeadlines.push({
            ...task,
            id: task._id,
            projectName: task.project?.name || task.projectName || "Individual Task",
          });
        }
      }
    }
  }

  upcomingDeadlines.sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate));
  myOverdueTasks.sort((a, b) => b.daysOverdue - a.daysOverdue);

  const myProjectProgress = personalProjects.map((p) => {
    const stats = myProjectTaskMap.get(p._id.toString()) || {
      total: 0,
      completed: 0,
      pending: 0,
    };
    const progress =
      stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0;
    return {
      id: p._id,
      _id: p._id,
      name: p.name,
      category: p.category,
      status: p.status,
      color: p.color || p.themeColor || "#4361EE",
      tasksCount: stats.total,
      completedTasksCount: stats.completed,
      pendingTasksCount: stats.pending,
      progress,
    };
  });

  const myActiveProjects = myProjectProgress.filter((p) => {
    const st = (p.status || "").toUpperCase();
    return st === "ACTIVE" || st === "IN_PROGRESS" || st === "PLANNING";
  });

  const myRecentActivities = [];
  for (const n of notifications) {
    const relatedTaskId = n.relatedTask?._id || n.relatedTask;
    myRecentActivities.push({
      id: `notif-${n._id}`,
      source: "notification",
      type: n.type || "general",
      title: n.title,
      message: n.message,
      actor: n.sender || null,
      link: n.link || (relatedTaskId ? `/tasks/${relatedTaskId}` : ""),
      timestamp: n.createdAt,
    });
  }
  for (const log of taskLogs) {
    myRecentActivities.push({
      id: `tlog-${log._id}`,
      source: "task_log",
      type: log.action || "TASK_UPDATED",
      title: log.taskTitle,
      message: log.details || log.action,
      actor: log.performedBy || null,
      link: log.taskId ? `/tasks/${log.taskId}` : "",
      timestamp: log.timestamp || log.createdAt,
    });
  }
  myRecentActivities.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

  const totalTasksCount = personalTasks.length;
  const completedCount = myCompletedTasks.length;
  const pendingCount = Math.max(0, totalTasksCount - completedCount);
  const completionRate =
    totalTasksCount > 0 ? Math.round((completedCount / totalTasksCount) * 100) : 0;

  const taskCompletionStats = buildTaskVelocityBuckets(personalTasks);
  const dailyBuckets = taskCompletionStats?.Daily || [];
  const completedTrend = dailyBuckets.map((b) => b.completed || 0);
  const activeTrend = dailyBuckets.map((b) => Math.max(0, (b.created || 0) - (b.completed || 0)));

  // Real 7-day project activity trend aligned to the same Daily buckets
  const nowDate = new Date();
  const projectsTrend = Array.from({ length: 7 }, (_, idx) => {
    const daysAgo = 6 - idx;
    const endOfBucket = new Date(
      nowDate.getFullYear(),
      nowDate.getMonth(),
      nowDate.getDate() - daysAgo + 1
    );
    return personalProjects.filter((p) => {
      const created = p.createdAt ? new Date(p.createdAt) : null;
      return !created || Number.isNaN(created.getTime()) || created < endOfBucket;
    }).length;
  });

  return {
    summary: {
      myTotalProjects: personalProjects.length,
      myActiveProjects: myActiveProjects.length,
      myTotalTasks: totalTasksCount,
      myAssignedTasks: myAssignedTasks.length,
      myCompletedTasks: completedCount,
      myPendingTasks: pendingCount,
      myOverdueTasks: myOverdueTasks.length,
      tasksDueToday: tasksDueToday.length,
      upcomingDeadlines: upcomingDeadlines.length,
      completionRate,
      trends: {
        completedTrend,
        activeTrend,
        projectsTrend,
      },
    },
    myActiveProjects: myActiveProjects.slice(0, 6),
    myProjectProgress: myProjectProgress.slice(0, 8),
    myAssignedTasks: myAssignedTasks.slice(0, 8),
    tasksDueToday: tasksDueToday.slice(0, 8),
    upcomingDeadlines: upcomingDeadlines.slice(0, 8),
    myOverdueTasks: myOverdueTasks.slice(0, 8),
    myCompletedTasks: myCompletedTasks.slice(0, 8),
    myRecentActivities: myRecentActivities.slice(0, 10),
    taskCompletionStats,
  };
};

/**
 * Search projects, tasks, and active colleagues strictly within the authenticated user's scope.
 */
export const searchScopedWorkspace = async (user, rawQuery = "", scopeMode = "personal") => {
  const trimmed = typeof rawQuery === "string" ? rawQuery.trim() : "";
  if (!trimmed) {
    return { projects: [], tasks: [], users: [] };
  }

  const s = escapeRegex(trimmed);
  const regex = { $regex: s, $options: "i" };

  // Projects: strictly projects where the user is a member/owner/manager (or all if admin in admin scope)
  const isAdminGlobal = user?.role === "admin" && scopeMode === "admin";
  const projectAccess = isAdminGlobal ? {} : buildPersonalProjectQuery(user);

  let taskAccess;
  if (isAdminGlobal) {
    taskAccess = {};
  } else if (scopeMode === "accessible") {
    const accessibleProjects = await ProjectModel.find(projectAccess)
      .select("_id")
      .lean();
    const accessibleProjectIds = accessibleProjects.map((p) => p._id);
    taskAccess = buildAccessibleTaskQuery(accessibleProjectIds, user);
  } else {
    taskAccess = buildPersonalTaskQuery(user);
  }

  const [projects, tasks, users] = await Promise.all([
    ProjectModel.find({
      $and: [
        projectAccess,
        {
          $or: [
            { name: regex },
            { key: regex },
            { category: regex },
            { description: regex },
          ],
        },
      ],
    })
      .select("name key category status color")
      .limit(6)
      .lean(),
    TaskModel.find({
      $and: [
        taskAccess,
        {
          $or: [
            { title: regex },
            { description: regex },
            { projectName: regex },
            { tags: regex },
          ],
        },
      ],
    })
      .populate("project", "name key color")
      .select("title status priority dueDate project projectName")
      .limit(6)
      .lean(),
    UserModel.find({
      isActive: true,
      approvalStatus: { $ne: "revoked" },
      $or: [{ name: regex }, { username: regex }, { email: regex }, { jobTitle: regex }],
    })
      .select("name username email avatar jobTitle department")
      .limit(5)
      .lean(),
  ]);

  return {
    projects: projects.map((p) => ({
      id: p._id,
      _id: p._id,
      name: p.name,
      key: p.key,
      category: p.category,
      status: p.status,
      color: p.color,
    })),
    tasks: tasks.map((t) => ({
      id: t._id,
      _id: t._id,
      title: t.title,
      status: t.status,
      priority: t.priority,
      dueDate: t.dueDate,
      projectName: t.project?.name || t.projectName || "Individual Task",
    })),
    users: users.map((u) => ({
      id: u._id,
      _id: u._id,
      name: u.name,
      username: u.username,
      email: u.email,
      avatar: u.avatar,
      jobTitle: u.jobTitle,
      department: u.department,
    })),
  };
};
