import mongoose from "mongoose";
import TaskModel from "../models/task.model.js";
import ProjectModel from "../models/project.model.js";
import UserModel from "../models/user.model.js";
import CommentModel from "../models/comment.model.js";
import NotificationModel from "../models/notification.model.js";
import AuditLogModel from "../models/auditLog.model.js";
import {
  uploadImage,
  deleteImage,
  safeCleanupFile,
  MEDIA_FOLDERS,
} from "../services/imagekit.service.js";
import { escapeRegex } from "../utils/regex.util.js";
import { parsePagination } from "../utils/controller.util.js";
import { checkFileDeletionAuthorization } from "../utils/fileAuth.util.js";
import {
  cleanupUnreferencedTaskFiles,
  resolveProjectMemberIds,
  filterExistingUserIds,
  resolveValidatedAssignees,
  buildAssigneeRoles,
  extractMentions,
  sanitizeAttachmentsPayload,
  dispatchNotifications,
} from "../services/task.service.js";
import {
  canViewProject,
  canAccessTask,
  canEditTask,
  canDeleteTask,
  isProjectViewer,
  canManageProject,
  buildPersonalProjectQuery,
  buildPersonalTaskQuery,
  buildAccessibleTaskQuery,
} from "../services/policy.service.js";
import { recordTaskActivityLog } from "../services/adminMonitoring.service.js";
import {
  notifyTaskCreated,
  notifyTaskUpdated,
  notifyTaskAssigned,
} from "../services/task-notification-email.service.js";

const formatBytesHelper = (bytes) => {
  if (!bytes || isNaN(bytes)) return "";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i] || "B"}`;
};

export const serializeLeanTask = (doc) => {
  if (!doc || typeof doc !== "object") return doc;
  if (typeof doc.toJSON === "function") return doc.toJSON();

  const ret = { ...doc };
  ret.id = ret.id || ret._id;

  if (ret.project) {
    ret.projectId = ret.project._id
      ? ret.project._id.toString()
      : ret.project.toString();
    if (ret.project.name && !ret.projectName) {
      ret.projectName = ret.project.name;
    }
  } else {
    ret.projectId = null;
    if (!ret.projectName) {
      ret.projectName = "Individual Task";
    }
  }

  if (Array.isArray(ret.subtasks)) {
    ret.subtasks = ret.subtasks.map((s, idx) => {
      const sId = s?._id ? s._id.toString() : s?.id || `st-${idx}`;
      return {
        id: sId,
        _id: sId,
        title: s?.title || "",
        completed: Boolean(s?.completed),
      };
    });
  }

  if (Array.isArray(ret.assignees)) {
    const roleMap = new Map();
    if (Array.isArray(ret.assigneeRoles)) {
      for (const entry of ret.assigneeRoles) {
        const uid = (entry?.user?._id || entry?.user?.id || entry?.user)?.toString();
        if (uid && Array.isArray(entry.roles) && entry.roles.length > 0) {
          roleMap.set(
            uid,
            entry.roles.map((r) => String(r || "").trim()).filter(Boolean),
          );
        }
      }
    }
    ret.assignees = ret.assignees.map((a) => {
      if (a && typeof a === "object" && (a._id || a.id)) {
        const aid = (a._id || a.id).toString();
        const savedRoles = roleMap.get(aid) || [];
        return {
          id: a._id || a.id,
          _id: a._id || a.id,
          name: a.name,
          email: a.email,
          username: a.username,
          avatar: a.avatar,
          jobTitle: a.jobTitle || "",
          role: a.role || "member",
          taskRoles: savedRoles,
          tags: savedRoles,
        };
      }
      return a;
    });
  }

  if (Array.isArray(ret.attachments)) {
    ret.attachments = ret.attachments.map((att, idx) => {
      const attId = att?._id ? att._id.toString() : att?.id || `att-${idx}`;
      const fSize = typeof att?.fileSize === "number" ? att.fileSize : 0;
      const formattedSize =
        att?.size || (fSize ? formatBytesHelper(fSize) : "");
      const fName = att?.fileName || att?.name || "attachment";
      const fUrl = att?.fileUrl || att?.url || "";
      const fType = att?.fileType || att?.type || "document";
      return {
        id: attId,
        _id: attId,
        fileId: att?.fileId || "",
        fileName: fName,
        name: fName,
        fileUrl: fUrl,
        url: fUrl,
        fileType: fType,
        type: fType,
        mimeType: att?.mimeType || "",
        fileSize: fSize,
        size: formattedSize,
        thumbnailUrl: att?.thumbnailUrl || (fType === "image" ? fUrl : ""),
        uploadedBy: att?.uploadedBy,
        uploadedAt: att?.uploadedAt || new Date(),
      };
    });
  }

  if (ret.progress === undefined) {
    if (!Array.isArray(ret.subtasks) || ret.subtasks.length === 0) {
      const normalizedStatus = String(ret.status || "")
        .trim()
        .toUpperCase();
      ret.progress =
        normalizedStatus === "COMPLETED" || normalizedStatus === "DONE"
          ? 100
          : 0;
    } else {
      const completed = ret.subtasks.filter((s) => s.completed).length;
      ret.progress = Math.round((completed / ret.subtasks.length) * 100);
    }
  }

  return ret;
};

/**
 * @desc    Get tasks (filterable by project, status, priority, search, assignee)
 * @route   GET /api/tasks OR GET /api/projects/:projectId/tasks
 * @access  Private
 */
export const getTasks = async (req, res) => {
  try {
    const rawProjectId = req.params?.projectId ?? req.query?.projectId;
    const projectId =
      typeof rawProjectId === "string"
        ? rawProjectId.trim()
        : rawProjectId instanceof mongoose.Types.ObjectId
          ? rawProjectId.toString()
          : "";
    const {
      status: rawStatus,
      priority: rawPriority,
      search: rawSearch,
      assignee: rawAssignee,
      scope: rawScope,
      isIndividual: rawIsIndividual,
      overdue: rawOverdue,
    } = req.query || {};

    const status = typeof rawStatus === "string" ? rawStatus.trim() : "";
    const priority = typeof rawPriority === "string" ? rawPriority.trim() : "";
    const search = typeof rawSearch === "string" ? rawSearch.trim() : "";
    const assignee = typeof rawAssignee === "string" ? rawAssignee.trim() : "";
    const scope = typeof rawScope === "string" ? rawScope.trim() : "";
    const isIndividualParam =
      typeof rawIsIndividual === "string" ? rawIsIndividual.trim() : "";
    const isOverdueParam =
      typeof rawOverdue === "string" ? rawOverdue.trim() : "";

    const query = {};
    const andConditions = [];

    if (
      projectId === "individual" ||
      projectId === "none" ||
      isIndividualParam === "true"
    ) {
      const individualBase = [
        { project: null },
        { project: { $exists: false } },
      ];
      const enforcePersonal =
        req.personalScope?.isPersonalScope ||
        scope === "mine" ||
        scope === "personal" ||
        req.user.role !== "admin";
      if (enforcePersonal) {
        andConditions.push({ $or: individualBase });
        andConditions.push(
          req.personalScope?.taskQuery || buildPersonalTaskQuery(req.user),
        );
      } else {
        andConditions.push({ $or: individualBase });
      }
    } else if (projectId) {
      if (!mongoose.Types.ObjectId.isValid(projectId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid project ID format",
        });
      }

      const project = await ProjectModel.findById(projectId);
      if (!project) {
        return res.status(404).json({
          success: false,
          message: "Project not found",
        });
      }

      if (
        !canViewProject(project, req.user) &&
        !project.isProjectMember?.(req.user._id, req.user.role)
      ) {
        return res.status(403).json({
          success: false,
          message: "You are not authorized to view tasks in this project",
        });
      }

      query.project = projectId;
    } else {
      // "projects" / "accessible" scope (e.g. Timeline "My Projects" tab):
      // returns all tasks across projects where the user is a member/owner/manager.
      // "mine" / "personal" (Dashboard, Tasks, "My Schedule"):
      // strictly returns only tasks where user is creator or assignee (zero extra project query).
      if (
        req.personalScope?.isProjectTasksScope ||
        scope === "projects" ||
        scope === "accessible"
      ) {
        const accessibleProjects = await ProjectModel.find(
          req.personalScope?.projectQuery ||
            buildPersonalProjectQuery(req.user),
        )
          .select("_id")
          .lean();

        const accessibleIds = accessibleProjects.map((p) => p._id);
        andConditions.push(buildAccessibleTaskQuery(accessibleIds, req.user));
      } else if (
        req.personalScope?.isPersonalScope ||
        scope === "mine" ||
        scope === "personal" ||
        req.user.role !== "admin"
      ) {
        andConditions.push(
          req.personalScope?.taskQuery || buildPersonalTaskQuery(req.user),
        );
      }
    }

    // Overdue or Status filter
    if (isOverdueParam === "true" || status.toUpperCase() === "OVERDUE") {
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);
      andConditions.push({
        dueDate: { $lt: startOfToday, $ne: null },
        status: { $nin: ["COMPLETED", "completed", "DONE", "done"] },
      });
    } else if (status && status !== "ALL") {
      const normalized = escapeRegex(status);
      query.status = { $regex: new RegExp(`^${normalized}$`, "i") };
    }

    // Priority filter
    if (priority && priority !== "ALL") {
      const normalized = escapeRegex(priority);
      query.priority = { $regex: new RegExp(`^${normalized}$`, "i") };
    }

    // Assignee filter
    if (assignee && assignee !== "ALL") {
      if (mongoose.Types.ObjectId.isValid(assignee)) {
        query.assignees = assignee;
      }
    }

    // Optional personal scope filter: only tasks created by or assigned to current user (applies to all roles)
    if (scope === "mine" || scope === "personal") {
      andConditions.push(buildPersonalTaskQuery(req.user));
    }

    // Search filter (SEC-02: Never overwrite access control conditions; combine via $and)
    if (search) {
      const s = escapeRegex(search);
      andConditions.push({
        $or: [
          { title: { $regex: s, $options: "i" } },
          { description: { $regex: s, $options: "i" } },
          { tags: { $regex: s, $options: "i" } },
          { assignedTo: { $regex: s, $options: "i" } },
        ],
      });
    }

    if (andConditions.length > 0) {
      query.$and = andConditions;
    }

    // PERF-03: Paginate list query with sensible boundaries
    const { pageNum, limitNum, skip } = parsePagination(req.query);

    const [total, rawTasks] = await Promise.all([
      TaskModel.countDocuments(query),
      TaskModel.find(query)
        .select(
          "title description project projectName isIndividual status priority startDate dueDate completedAt estimatedTime creator assignees assigneeRoles assignedTo tags subtasks attachments mentions comment order createdAt updatedAt",
        )
        .populate("project", "name key color themeColor status category")
        .populate("creator", "name email avatar username jobTitle")
        .populate("assignees", "name email avatar username jobTitle role")
        .populate("mentions", "name email avatar username")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum)
        .lean(),
    ]);

    const tasks = (rawTasks || []).map(serializeLeanTask);

    return res.status(200).json({
      success: true,
      count: tasks.length,
      tasks,
      data: tasks,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  } catch (error) {
    console.error("getTasks error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error fetching tasks",
    });
  }
};

/**
 * @desc    Get single task by ID
 * @route   GET /api/tasks/:taskId
 * @access  Private
 */
export const getTaskById = async (req, res) => {
  try {
    const { taskId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(taskId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid task ID format",
      });
    }

    const task = await TaskModel.findById(taskId)
      .populate(
        "project",
        "name key color themeColor status category manager owner members",
      )
      .populate("creator", "name email avatar username jobTitle")
      .populate("assignees", "name email avatar username jobTitle role")
      .populate("mentions", "name email avatar username");

    if (!task) {
      return res.status(404).json({
        success: false,
        message: "Task not found",
      });
    }

    // Access check (SEC-02, SEC-07): verify project membership or individual task ownership
    if (!canAccessTask(task, req.user, task.project)) {
      return res.status(403).json({
        success: false,
        message: task.project
          ? "You are not authorized to view this task"
          : "You are not authorized to view this individual task",
      });
    }

    return res.status(200).json({
      success: true,
      task,
      data: task,
    });
  } catch (error) {
    console.error("getTaskById error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error fetching task details",
    });
  }
};

/**
 * @desc    Create new task
 * @route   POST /api/tasks OR POST /api/projects/:projectId/tasks
 * @access  Private
 */
export const createTask = async (req, res) => {
  try {
    const projectId = req.params?.projectId || req.body?.projectId;
    const {
      title,
      description,
      status,
      priority,
      startDate,
      dueDate,
      estimatedTime,
      assignees,
      tags,
      subtasks,
      attachments,
      comment,
      mentions,
    } = req.body || {};

    if (typeof title !== "string" || !title.trim()) {
      return res.status(400).json({
        success: false,
        message: "Task title is required",
      });
    }

    const isIndividual =
      !projectId ||
      projectId === "none" ||
      projectId === "individual" ||
      projectId === "";

    let project = null;
    let projectMemberUserIds = null;

    if (!isIndividual) {
      if (!mongoose.Types.ObjectId.isValid(projectId)) {
        return res.status(400).json({
          success: false,
          message: "Valid projectId is required",
        });
      }

      project = await ProjectModel.findById(projectId);
      if (!project) {
        return res.status(404).json({
          success: false,
          message: "Project not found",
        });
      }

      if (
        !canViewProject(project, req.user) &&
        !project.isProjectMember?.(req.user._id, req.user.role)
      ) {
        return res.status(403).json({
          success: false,
          message: "You must be a member of this project to create tasks",
        });
      }

      if (isProjectViewer(project, req.user)) {
        return res.status(403).json({
          success: false,
          message:
            "Viewers have read-only permissions and cannot create tasks in this project.",
        });
      }

      // Validate project member user IDs
      projectMemberUserIds = resolveProjectMemberIds(project);
    }

    // Validate and sanitize assignees
    const assigneeResolution = await resolveValidatedAssignees(
      assignees,
      projectMemberUserIds,
      project?.name,
    );
    if (assigneeResolution.errorMessage) {
      return res.status(400).json({
        success: false,
        message: assigneeResolution.errorMessage,
      });
    }
    const sanitizedAssignees = assigneeResolution.userIds;

    // Extract @mentions from description and combine with explicit mentions
    const textMentions = await extractMentions(
      description,
      projectMemberUserIds,
    );
    const combinedMentions = new Set(textMentions);

    if (Array.isArray(mentions) && mentions.length > 0) {
      const explicitIds = mentions
        .map((m) => (typeof m === "string" ? m : m?.id || m?._id))
        .filter((mid) => mid && mongoose.Types.ObjectId.isValid(mid))
        .map((mid) => mid.toString());

      if (projectMemberUserIds) {
        explicitIds.forEach((mid) => {
          if (projectMemberUserIds.includes(mid)) combinedMentions.add(mid);
        });
      } else {
        const existingMentionIds = await filterExistingUserIds(explicitIds);
        existingMentionIds.forEach((mid) => combinedMentions.add(mid));
      }
    }

    // Build comma-separated names for quick search / legacy display & fetch jobTitle for default role tags
    let assignedNames = "Unassigned";
    const assignedUserMap = new Map();
    if (sanitizedAssignees.length > 0) {
      const assignedUsers = await UserModel.find({
        _id: { $in: sanitizedAssignees },
      }).select("name jobTitle");
      assignedUsers.forEach((u) => assignedUserMap.set(u._id.toString(), u));
      assignedNames = assignedUsers.map((u) => u.name).join(", ");
    }

    const sanitizedAssigneeRoles = buildAssigneeRoles(
      assignees,
      sanitizedAssignees,
      assignedUserMap,
    );

    // Format subtasks
    const formattedSubtasks = Array.isArray(subtasks)
      ? subtasks.map((s) => ({
          title: typeof s === "string" ? s : s.title,
          completed: Boolean(s.completed),
        }))
      : [];

    // Format & sanitize attachments
    const attachmentValidation = sanitizeAttachmentsPayload(
      attachments,
      req.user._id,
    );
    if (attachmentValidation.errorMessage) {
      return res.status(400).json({
        success: false,
        message: attachmentValidation.errorMessage,
      });
    }
    const sanitizedAttachments = attachmentValidation.sanitized;

    const task = await TaskModel.create({
      title: title.trim(),
      description: description || "",
      project: project ? project._id : null,
      projectName: project
        ? project.name
        : req.body.projectName || "Individual Task",
      isIndividual: !project,
      status: status || "TODO",
      priority: priority || "MEDIUM",
      startDate: startDate || new Date(),
      dueDate: dueDate,
      estimatedTime: estimatedTime || "8h",
      creator: req.user._id,
      assignees: sanitizedAssignees,
      assigneeRoles: sanitizedAssigneeRoles,
      assignedTo: assignedNames,
      tags: Array.isArray(tags) ? tags : [],
      subtasks: formattedSubtasks,
      attachments: sanitizedAttachments,
      comment: comment || "",
      mentions: Array.from(combinedMentions),
    });

    // Create notifications for assignees and mentioned users concurrently
    const taskNotifications = [];
    for (const assigneeId of sanitizedAssignees) {
      if (assigneeId.toString() !== req.user._id.toString()) {
        taskNotifications.push({
          recipient: assigneeId,
          sender: req.user._id,
          type: "assignment",
          title: "New Task Assigned",
          message: project
            ? `${req.user.name} assigned you to "${task.title}" in ${project.name}.`
            : `${req.user.name} assigned you to individual task "${task.title}".`,
          link: `/tasks/${task._id}`,
          relatedProject: project ? project._id : undefined,
          relatedTask: task._id,
        });
      }
    }

    for (const mentionedId of combinedMentions) {
      if (
        mentionedId.toString() !== req.user._id.toString() &&
        !sanitizedAssignees.includes(mentionedId.toString())
      ) {
        taskNotifications.push({
          recipient: mentionedId,
          sender: req.user._id,
          type: "mention",
          title: "Mentioned in Task",
          message: `${req.user.name} mentioned you in task "${task.title}".`,
          link: `/tasks/${task._id}`,
          relatedProject: project ? project._id : undefined,
          relatedTask: task._id,
        });
      }
    }
    await dispatchNotifications(taskNotifications);

    const populated = await TaskModel.findById(task._id)
      .populate("project", "name key color themeColor status category")
      .populate("creator", "name email avatar username jobTitle")
      .populate("assignees", "name email avatar username jobTitle role")
      .populate("mentions", "name email avatar username");

    await recordTaskActivityLog({
      action: "TASK_CREATED",
      task: populated || task,
      project,
      newStatus: task.status,
      newPriority: task.priority,
      details: `Created task "${task.title}" (${task.priority || "MEDIUM"} priority)`,
      user: req.user,
    });

    // Notify all assigned members of the new task (non-blocking;
    // delivery failures never roll back the task creation).
    notifyTaskCreated(populated || task, req.user, project, sanitizedAssignees);

    return res.status(201).json({
      success: true,
      message: "Task created successfully",
      task: populated,
      data: populated,
    });
  } catch (error) {
    console.error("createTask error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error creating task",
    });
  }
};

/**
 * @desc    Update task (details, status, priority, assignees, subtasks)
 * @route   PATCH /api/tasks/:taskId (also PUT)
 * @access  Private
 */
export const updateTask = async (req, res) => {
  try {
    const { taskId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(taskId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid task ID format",
      });
    }

    const task = await TaskModel.findById(taskId);
    if (!task) {
      return res.status(404).json({
        success: false,
        message: "Task not found",
      });
    }

    let project = null;
    let projectMemberUserIds = null;
    if (task.project) {
      project = await ProjectModel.findById(task.project);
      if (!project || !canViewProject(project, req.user)) {
        return res.status(403).json({
          success: false,
          message: "You are not authorized to update tasks in this project",
        });
      }

      // Project member IDs for validation
      projectMemberUserIds = [
        project.manager?.toString(),
        project.owner?.toString(),
        ...(project.members || []).map((m) =>
          (m.user?._id || m.user?.id || m.user || m.id || m._id)?.toString(),
        ),
      ].filter(Boolean);
    }

    if (!canEditTask(task, req.user, project)) {
      return res.status(403).json({
        success: false,
        message:
          project && isProjectViewer(project, req.user)
            ? "Viewers have read-only permissions and cannot update tasks in this project."
            : "You are not authorized to update this task. Members can only update tasks assigned to them or created by them.",
      });
    }

    const previousStatus = task.status;
    const previousPriority = task.priority;
    const previousTitle = task.title;
    const previousDescription = task.description;
    const previousDueDate = task.dueDate;
    const previousAssignees = (task.assignees || []).map((a) =>
      (a?._id || a?.id || a)?.toString(),
    );

    // Validate title if updated
    if (req.body.title !== undefined) {
      if (typeof req.body.title !== "string" || !req.body.title.trim()) {
        return res.status(400).json({
          success: false,
          message: "Task title is required.",
        });
      }
      if (req.body.title.trim().length < 3) {
        return res.status(400).json({
          success: false,
          message: "Task title must be at least 3 characters.",
        });
      }
      task.title = req.body.title.trim();
    }

    // Validate dates if updated
    const prospectiveStart =
      req.body.startDate !== undefined
        ? req.body.startDate
          ? new Date(req.body.startDate)
          : null
        : task.startDate;
    const prospectiveDue =
      req.body.dueDate !== undefined
        ? req.body.dueDate
          ? new Date(req.body.dueDate)
          : null
        : task.dueDate;

    if (
      prospectiveStart &&
      prospectiveDue &&
      !isNaN(prospectiveStart.getTime()) &&
      !isNaN(prospectiveDue.getTime())
    ) {
      if (prospectiveDue.getTime() < prospectiveStart.getTime()) {
        return res.status(400).json({
          success: false,
          message: "Due date cannot be before start date.",
        });
      }
    }

    // Update project association if provided and permitted
    if (req.body.projectId !== undefined || req.body.project !== undefined) {
      const rawTarget =
        req.body.projectId !== undefined
          ? req.body.projectId
          : req.body.project;

      let normalizedTargetId = null;
      if (
        rawTarget &&
        rawTarget !== "null" &&
        rawTarget !== "undefined" &&
        rawTarget !== ""
      ) {
        if (typeof rawTarget === "object") {
          normalizedTargetId = (
            rawTarget._id ||
            rawTarget.id ||
            rawTarget
          )?.toString();
        } else {
          normalizedTargetId = rawTarget.toString();
        }
      }

      const currentProjId =
        (task.project?._id || task.project)?.toString() || null;

      // Only enforce reassignment authorization if the project is actually changing
      if (currentProjId !== normalizedTargetId) {
        const isSystemAdmin = req.user.role === "admin";
        const isTaskCreator =
          (task.creator?._id || task.creator)?.toString() ===
          req.user._id.toString();
        const isProjectManager = project && canManageProject(project, req.user);
        if (!isSystemAdmin && !isTaskCreator && !isProjectManager) {
          return res.status(403).json({
            success: false,
            message:
              "Only the task creator, project manager, or an administrator can reassign this task to another project.",
          });
        }

        if (!normalizedTargetId) {
          task.project = null;
          task.projectName = "Individual Task";
          task.isIndividual = true;
          project = null;
          projectMemberUserIds = null;
        } else {
          if (!mongoose.Types.ObjectId.isValid(normalizedTargetId)) {
            return res.status(400).json({
              success: false,
              message: "Invalid target project ID format.",
            });
          }
          const targetProj = await ProjectModel.findById(normalizedTargetId);
          if (!targetProj) {
            return res.status(404).json({
              success: false,
              message: "Target project not found.",
            });
          }
          if (!canViewProject(targetProj, req.user)) {
            return res.status(403).json({
              success: false,
              message: `You are not authorized to assign tasks to project "${targetProj.name}".`,
            });
          }
          if (isProjectViewer(targetProj, req.user)) {
            return res.status(403).json({
              success: false,
              message:
                "Viewers have read-only permissions and cannot assign tasks to this project.",
            });
          }
          task.project = targetProj._id;
          task.projectName = targetProj.name;
          task.isIndividual = false;
          project = targetProj;
          projectMemberUserIds = resolveProjectMemberIds(targetProj);
        }
      }
    }

    // Validate assignees if updated
    if (req.body.assignees !== undefined) {
      const assigneeResolution = await resolveValidatedAssignees(
        req.body.assignees,
        projectMemberUserIds,
        project?.name,
      );
      if (assigneeResolution.errorMessage) {
        return res.status(400).json({
          success: false,
          message: assigneeResolution.errorMessage,
        });
      }
      const sanitized = assigneeResolution.userIds;
      task.assignees = sanitized;

      const updatedUserMap = new Map();
      if (sanitized.length > 0) {
        const users = await UserModel.find({ _id: { $in: sanitized } }).select(
          "name jobTitle",
        );
        users.forEach((u) => updatedUserMap.set(u._id.toString(), u));
        task.assignedTo = users.map((u) => u.name).join(", ");
      } else {
        task.assignedTo = "Unassigned";
      }

      task.assigneeRoles = buildAssigneeRoles(
        req.body.assignees,
        sanitized,
        updatedUserMap,
        task.assigneeRoles,
      );
    }

    // Process & track attachments modification
    let removedAttachmentFileIds = [];
    if (req.body.attachments !== undefined) {
      const oldAttachments = task.attachments || [];
      const oldFileIds = oldAttachments.map((a) => a.fileId).filter(Boolean);

      const attachmentValidation = sanitizeAttachmentsPayload(
        req.body.attachments,
        req.user._id,
        oldAttachments,
      );
      if (attachmentValidation.errorMessage) {
        return res.status(400).json({
          success: false,
          message: attachmentValidation.errorMessage,
        });
      }

      const sanitizedAttachments = attachmentValidation.sanitized;
      const newFileIds = new Set(sanitizedAttachments.map((a) => a.fileId));
      removedAttachmentFileIds = oldFileIds.filter(
        (fId) => !newFileIds.has(fId),
      );
      task.attachments = sanitizedAttachments;
    }

    const simpleFields = [
      "description",
      "status",
      "priority",
      "startDate",
      "dueDate",
      "estimatedTime",
      "tags",
      "subtasks",
      "comment",
    ];

    simpleFields.forEach((f) => {
      if (req.body[f] !== undefined) {
        task[f] = req.body[f];
      }
    });

    // Check new mentions if description updated
    if (req.body.description !== undefined) {
      const textMentions = await extractMentions(
        req.body.description,
        projectMemberUserIds,
      );
      const existingMentions = (task.mentions || []).map((m) => m.toString());

      textMentions.forEach((mId) => {
        if (!existingMentions.includes(mId)) {
          task.mentions.push(mId);
          // Notify
          if (mId !== req.user._id.toString()) {
            NotificationModel.create({
              recipient: mId,
              sender: req.user._id,
              type: "mention",
              title: "Mentioned in Task",
              message: `${req.user.name} mentioned you in task "${task.title}".`,
              link: `/tasks/${task._id}`,
              relatedProject: project ? project._id : undefined,
              relatedTask: task._id,
            }).catch(console.error);
          }
        }
      });
    }

    try {
      await task.save();
    } catch (saveErr) {
      const isVersionConflict =
        saveErr.name === "VersionError" ||
        saveErr.name === "DocumentNotFoundError" ||
        saveErr instanceof mongoose.Error.VersionError ||
        saveErr.message?.includes("No matching document found") ||
        saveErr.message?.includes("version");

      if (
        isVersionConflict &&
        typeof TaskModel.findByIdAndUpdate === "function"
      ) {
        await TaskModel.findByIdAndUpdate(task._id, {
          $set: {
            title: task.title,
            description: task.description,
            project: task.project,
            projectName: task.projectName,
            isIndividual: task.isIndividual,
            status: task.status,
            priority: task.priority,
            startDate: task.startDate,
            dueDate: task.dueDate,
            estimatedTime: task.estimatedTime,
            assignees: task.assignees,
            assignedTo: task.assignedTo,
            tags: task.tags,
            subtasks: task.subtasks,
            comment: task.comment,
            attachments: task.attachments,
          },
        });
      } else {
        throw saveErr;
      }
    }

    const populated = await TaskModel.findById(task._id)
      .populate("project", "name key color themeColor status category")
      .populate("creator", "name email avatar username jobTitle")
      .populate("assignees", "name email avatar username jobTitle role")
      .populate("mentions", "name email avatar username");

    if (removedAttachmentFileIds.length > 0) {
      await cleanupUnreferencedTaskFiles(
        removedAttachmentFileIds,
        "task update",
      );
    }

    const changeParts = [];
    let activityAction = "TASK_UPDATED";
    if (req.body.status !== undefined && task.status !== previousStatus) {
      activityAction = "TASK_STATUS_CHANGED";
      changeParts.push(`Status: ${previousStatus} -> ${task.status}`);
    }
    if (req.body.priority !== undefined && task.priority !== previousPriority) {
      if (activityAction === "TASK_UPDATED")
        activityAction = "TASK_PRIORITY_CHANGED";
      changeParts.push(`Priority: ${previousPriority} -> ${task.priority}`);
    }
    if (req.body.assignees !== undefined) {
      const updatedAssigneesStr = (task.assignees || [])
        .map((a) => (a?._id || a?.id || a)?.toString())
        .join(",");
      if (updatedAssigneesStr !== previousAssignees.join(",")) {
        if (activityAction === "TASK_UPDATED") activityAction = "TASK_ASSIGNED";
        changeParts.push(`Assignees: ${task.assignedTo || "Unassigned"}`);
      }
    }
    if (req.body.title !== undefined) {
      changeParts.push("Title updated");
    }
    if (req.body.dueDate !== undefined) {
      changeParts.push("Due date updated");
    }
    if (changeParts.length === 0) {
      changeParts.push("Task details updated");
    }

    await recordTaskActivityLog({
      action: activityAction,
      task: populated || task,
      project,
      previousStatus,
      newStatus: task.status,
      previousPriority,
      newPriority: task.priority,
      details: changeParts.join(" • "),
      user: req.user,
    });

    // Trigger non-blocking notifications for new assignees & status updates
    const currentUserId = req.user._id.toString();
    const updatedAssigneeIds = (task.assignees || []).map((a) =>
      (a?._id || a?.id || a)?.toString(),
    );
    const newlyAddedAssignees = updatedAssigneeIds.filter(
      (id) => id && !previousAssignees.includes(id) && id !== currentUserId,
    );

    const updateNotifications = [];
    for (const assigneeId of newlyAddedAssignees) {
      updateNotifications.push({
        recipient: assigneeId,
        sender: req.user._id,
        type: "assignment",
        title: "Assigned to Task",
        message: project
          ? `${req.user.name || "A teammate"} assigned you to "${task.title}" in ${project.name}.`
          : `${req.user.name || "A teammate"} assigned you to task "${task.title}".`,
        link: `/tasks/${task._id}`,
        relatedProject: project ? project._id : undefined,
        relatedTask: task._id,
      });
    }

    if (req.body.status !== undefined && task.status !== previousStatus) {
      const creatorId = (task.creator?._id || task.creator)?.toString();
      const statusRecipients = new Set([
        ...updatedAssigneeIds,
        ...(creatorId ? [creatorId] : []),
      ]);
      statusRecipients.delete(currentUserId);
      newlyAddedAssignees.forEach((id) => statusRecipients.delete(id));

      for (const recipientId of statusRecipients) {
        updateNotifications.push({
          recipient: recipientId,
          sender: req.user._id,
          type: "status_change",
          title: "Task Status Updated",
          message: `${req.user.name || "A teammate"} changed "${task.title}" from ${previousStatus} to ${task.status}.`,
          link: `/tasks/${task._id}`,
          relatedProject: project ? project._id : undefined,
          relatedTask: task._id,
        });
      }
    }
    await dispatchNotifications(updateNotifications);

    // Notify relevant task members of meaningful changes, excluding the actor
    // who performed the update (non-blocking; no changes = no email).
    notifyTaskUpdated(
      populated || task,
      {
        title: previousTitle,
        description: previousDescription,
        status: previousStatus,
        priority: previousPriority,
        dueDate: previousDueDate,
      },
      req.user,
      project,
      ["title", "description", "status", "priority", "dueDate"],
      [...[currentUserId], ...newlyAddedAssignees],
    );

    // Notify only newly assigned members (non-blocking).
    if (newlyAddedAssignees.length > 0) {
      notifyTaskAssigned(
        populated || task,
        project,
        req.user,
        newlyAddedAssignees,
      );
    }

    return res.status(200).json({
      success: true,
      message: "Task updated successfully",
      task: populated,
      data: populated,
    });
  } catch (error) {
    console.error("updateTask error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error updating task",
    });
  }
};

/**
 * @desc    Delete task
 * @route   DELETE /api/tasks/:taskId
 * @access  Private
 */
export const deleteTask = async (req, res) => {
  try {
    const { taskId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(taskId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid task ID format",
      });
    }

    const task = await TaskModel.findById(taskId);
    if (!task) {
      return res.status(404).json({
        success: false,
        message: "Task not found",
      });
    }

    const project = task.project
      ? await ProjectModel.findById(task.project)
      : null;

    if (project && !canViewProject(project, req.user)) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to delete tasks in this project",
      });
    }

    if (!canDeleteTask(task, req.user, project)) {
      return res.status(403).json({
        success: false,
        message:
          "You can only delete your own task, or be an admin/project manager.",
      });
    }

    // Mandatory deletion reason validation (backend independent verification)
    const rawReason = req.body?.reason || req.query?.reason;
    if (!rawReason || typeof rawReason !== "string" || !rawReason.trim()) {
      return res.status(400).json({
        success: false,
        message: "A reason for deletion is mandatory.",
      });
    }

    const trimmedReason = rawReason.trim();
    if (trimmedReason.length > 500) {
      return res.status(400).json({
        success: false,
        message: "Deletion reason cannot exceed 500 characters.",
      });
    }

    // Persist immutable audit record before permanent deletion
    await AuditLogModel.create({
      action: "TASK_DELETED",
      entityType: "Task",
      taskId: task._id,
      taskTitle: task.title,
      projectId: project ? project._id : task.project || null,
      projectName: project
        ? project.name
        : task.projectName || "Individual Task",
      deletedBy: req.user._id,
      deletedByName: req.user.name || req.user.username || "Team Member",
      deletedByEmail: req.user.email || "",
      reason: trimmedReason,
      timestamp: new Date(),
    });

    await recordTaskActivityLog({
      action: "TASK_DELETED",
      task,
      project,
      previousStatus: task.status,
      newStatus: "DELETED",
      details: `Deleted task: ${trimmedReason}`,
      user: req.user,
    });

    const taskAttachments = [...(task.attachments || [])];

    await CommentModel.deleteMany({ task: taskId });
    await TaskModel.findByIdAndDelete(taskId);

    // Safely delete associated files from ImageKit if not referenced elsewhere
    await cleanupUnreferencedTaskFiles(
      taskAttachments.map((att) => att.fileId),
      "task delete",
    );

    return res.status(200).json({
      success: true,
      message: "Task deleted successfully",
    });
  } catch (error) {
    console.error("deleteTask error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error deleting task",
    });
  }
};

/**
 * @desc    Toggle subtask completion
 * @route   PATCH /api/tasks/:taskId/subtasks/:subtaskId
 * @access  Private
 */
export const toggleSubtask = async (req, res) => {
  try {
    const { taskId, subtaskId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(taskId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid task ID format",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(subtaskId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid subtask ID format",
      });
    }

    const task = await TaskModel.findById(taskId).populate("project");
    if (!task) {
      return res.status(404).json({
        success: false,
        message: "Task not found",
      });
    }

    // BUG-09: Verify user has authorization to modify this task
    if (task.project && !canViewProject(task.project, req.user)) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to modify subtasks in this project",
      });
    }

    if (!canEditTask(task, req.user, task.project)) {
      return res.status(403).json({
        success: false,
        message:
          task.project && isProjectViewer(task.project, req.user)
            ? "Viewers have read-only permissions and cannot modify subtasks"
            : task.project
              ? "You are not authorized to modify subtasks in this project"
              : "You are not authorized to modify subtasks on this individual task",
      });
    }

    const sub = task.subtasks.id(subtaskId);
    if (!sub) {
      return res.status(404).json({
        success: false,
        message: "Subtask not found",
      });
    }

    sub.completed = !sub.completed;
    try {
      await task.save();
    } catch (saveErr) {
      if (
        saveErr.name === "VersionError" ||
        saveErr.message?.includes("No matching document found")
      ) {
        await TaskModel.updateOne(
          { _id: taskId, "subtasks._id": subtaskId },
          { $set: { "subtasks.$.completed": sub.completed } },
        );
      } else {
        throw saveErr;
      }
    }

    const populated = await TaskModel.findById(taskId)
      .populate("project", "name key color themeColor status category")
      .populate("creator", "name email avatar username jobTitle")
      .populate("assignees", "name email avatar username jobTitle role");

    await recordTaskActivityLog({
      action: "SUBTASK_TOGGLED",
      task: populated || task,
      project: task.project,
      previousStatus: task.status,
      newStatus: task.status,
      details: `${sub.completed ? "Completed" : "Reopened"} subtask "${sub.title}"`,
      user: req.user,
    });

    return res.status(200).json({
      success: true,
      message: "Subtask updated",
      task: populated,
      data: populated,
    });
  } catch (error) {
    console.error("toggleSubtask error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error toggling subtask",
    });
  }
};

/**
 * @desc    Get comments for task
 * @route   GET /api/tasks/:taskId/comments
 * @access  Private
 */
export const getTaskComments = async (req, res) => {
  try {
    const { taskId } = req.params || {};
    const { page, limit } = req.query || {};

    if (!mongoose.Types.ObjectId.isValid(taskId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid task ID format",
      });
    }

    const task = await TaskModel.findById(taskId).populate("project");
    if (!task) {
      return res.status(404).json({
        success: false,
        message: "Task not found",
      });
    }

    // Access check (SEC-07): verify project membership or individual task ownership
    if (!canAccessTask(task, req.user, task.project)) {
      return res.status(403).json({
        success: false,
        message: task.project
          ? "You are not authorized to view comments on this task"
          : "You are not authorized to view comments on this individual task",
      });
    }

    // PERF-03: Paginate list query with sensible boundaries
    const pageNum = Math.max(1, parseInt(page) || 1);
    const limitNum =
      req.query.limit !== undefined || req.query.page !== undefined
        ? Math.min(100, Math.max(1, parseInt(limit) || 20))
        : 100;

    const [total, comments] = await Promise.all([
      CommentModel.countDocuments({ task: taskId }),
      CommentModel.find({ task: taskId })
        .populate("author", "name email avatar username jobTitle")
        .populate("mentions", "name email avatar username")
        .sort({ createdAt: 1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum),
    ]);

    return res.status(200).json({
      success: true,
      count: comments.length,
      comments,
      data: comments,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  } catch (error) {
    console.error("getTaskComments error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error fetching comments",
    });
  }
};

/**
 * @desc    Create comment on task with @mentions
 * @route   POST /api/tasks/:taskId/comments
 * @access  Private
 */
export const createTaskComment = async (req, res) => {
  try {
    const { taskId } = req.params;
    const { content, mentions } = req.body || {};

    if (typeof content !== "string" || !content.trim()) {
      return res.status(400).json({
        success: false,
        message: "Comment content is required",
      });
    }

    const task = await TaskModel.findById(taskId);
    if (!task) {
      return res.status(404).json({
        success: false,
        message: "Task not found",
      });
    }

    let project = null;
    let projectMemberUserIds = null;
    if (task.project) {
      project = await ProjectModel.findById(task.project);
      if (!project || !canViewProject(project, req.user)) {
        return res.status(403).json({
          success: false,
          message: "You are not authorized to comment on this task",
        });
      }

      if (isProjectViewer(project, req.user)) {
        return res.status(403).json({
          success: false,
          message:
            "Viewers have read-only permissions and cannot comment on tasks",
        });
      }

      projectMemberUserIds = [
        project.manager?.toString(),
        project.owner?.toString(),
        ...(project.members || []).map((m) =>
          (m.user?._id || m.user?.id || m.user || m.id || m._id)?.toString(),
        ),
      ].filter(Boolean);
    } else {
      if (!canAccessTask(task, req.user)) {
        return res.status(403).json({
          success: false,
          message: "You are not authorized to comment on this individual task",
        });
      }
    }

    // Extract mentions from comment text
    const textMentions = await extractMentions(content, projectMemberUserIds);
    const combinedMentions = new Set(textMentions);

    if (Array.isArray(mentions) && mentions.length > 0) {
      const explicitIds = mentions
        .map((m) => (typeof m === "string" ? m : m?.id || m?._id))
        .filter((mid) => mid && mongoose.Types.ObjectId.isValid(mid))
        .map((mid) => mid.toString());

      if (projectMemberUserIds) {
        explicitIds.forEach((mid) => {
          if (projectMemberUserIds.includes(mid)) combinedMentions.add(mid);
        });
      } else {
        const existingMentionIds = await filterExistingUserIds(explicitIds);
        existingMentionIds.forEach((mid) => combinedMentions.add(mid));
      }
    }

    const comment = await CommentModel.create({
      task: task._id,
      project: project ? project._id : null,
      author: req.user._id,
      content: content.trim(),
      mentions: Array.from(combinedMentions),
    });

    // Notify mentioned users and assignees concurrently
    const commentNotifications = [];
    for (const mentionedId of combinedMentions) {
      if (mentionedId.toString() !== req.user._id.toString()) {
        commentNotifications.push({
          recipient: mentionedId,
          sender: req.user._id,
          type: "mention",
          title: "Mentioned in Comment",
          message: `${req.user.name} mentioned you on task "${task.title}": "${content.slice(0, 80)}..."`,
          link: `/tasks/${task._id}`,
          relatedProject: project ? project._id : undefined,
          relatedTask: task._id,
        });
      }
    }

    for (const assigneeId of task.assignees || []) {
      const aId = assigneeId.toString();
      if (aId !== req.user._id.toString() && !combinedMentions.has(aId)) {
        commentNotifications.push({
          recipient: aId,
          sender: req.user._id,
          type: "comment",
          title: "New Task Comment",
          message: `${req.user.name} commented on "${task.title}".`,
          link: `/tasks/${task._id}`,
          relatedProject: project ? project._id : undefined,
          relatedTask: task._id,
        });
      }
    }
    await dispatchNotifications(commentNotifications);

    const populated = await CommentModel.findById(comment._id)
      .populate("author", "name email avatar username jobTitle")
      .populate("mentions", "name email avatar username");

    return res.status(201).json({
      success: true,
      message: "Comment added successfully",
      comment: populated,
      data: populated,
    });
  } catch (error) {
    console.error("createTaskComment error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error posting comment",
    });
  }
};

/**
 * @desc    Delete a comment on a task
 * @route   DELETE /api/tasks/:taskId/comments/:commentId
 * @access  Private
 */
export const deleteTaskComment = async (req, res) => {
  try {
    const { taskId, commentId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(taskId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid task ID format",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(commentId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid comment ID format",
      });
    }

    const comment = await CommentModel.findById(commentId);
    if (!comment) {
      return res.status(404).json({
        success: false,
        message: "Comment not found",
      });
    }

    // Verify comment belongs to specified task
    if (comment.task?.toString() !== taskId) {
      return res.status(400).json({
        success: false,
        message: "Comment does not belong to the specified task",
      });
    }

    const task = await TaskModel.findById(taskId).populate("project");
    if (!task) {
      return res.status(404).json({
        success: false,
        message: "Task not found",
      });
    }

    // SEC-03: Authorization check strictly enforced (author, admin, task creator, or project manager)
    const isAuthor =
      (comment.author?._id || comment.author)?.toString() ===
      req.user._id.toString();
    const isAdmin = req.user.role === "admin";
    const isTaskCreator =
      (task.creator?._id || task.creator)?.toString() ===
      req.user._id.toString();
    const isProjectManager = Boolean(
      task.project && canManageProject(task.project, req.user),
    );

    if (!isAuthor && !isAdmin && !isTaskCreator && !isProjectManager) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to delete this comment",
      });
    }

    await CommentModel.findByIdAndDelete(commentId);

    return res.status(200).json({
      success: true,
      message: "Comment deleted successfully",
      commentId,
    });
  } catch (error) {
    console.error("deleteTaskComment error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error deleting comment",
    });
  }
};

/**
 * @desc    Clear / delete all comments for a task
 * @route   DELETE /api/tasks/:taskId/comments
 * @access  Private
 */
export const clearTaskComments = async (req, res) => {
  try {
    const { taskId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(taskId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid task ID format",
      });
    }

    const task = await TaskModel.findById(taskId).populate("project");
    if (!task) {
      return res.status(404).json({
        success: false,
        message: "Task not found",
      });
    }

    // SEC-04: Enforce authorization - only admin, task creator, or project manager can clear discussion
    const isAdmin = req.user.role === "admin";
    const isTaskCreator =
      (task.creator?._id || task.creator)?.toString() ===
      req.user._id.toString();
    const isProjectManager = Boolean(
      task.project && canManageProject(task.project, req.user),
    );

    if (!isAdmin && !isTaskCreator && !isProjectManager) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to clear comments on this task",
      });
    }

    await CommentModel.deleteMany({ task: taskId });

    return res.status(200).json({
      success: true,
      message: "All discussion activities cleared successfully",
    });
  } catch (error) {
    console.error("clearTaskComments error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error clearing comments",
    });
  }
};

/**
 * @desc    Upload attachments to ImageKit (used by Create Task and Edit Task)
 * @route   POST /api/tasks/attachments/upload
 * @access  Private
 */
export const uploadTaskAttachments = async (req, res) => {
  try {
    const files =
      req.uploadedAttachments ||
      (req.files
        ? Array.isArray(req.files)
          ? req.files
          : Object.values(req.files).flat()
        : req.file
          ? [req.file]
          : []);

    if (!files || files.length === 0) {
      return res.status(400).json({
        success: false,
        message:
          "No files uploaded. Please upload files using field name 'files' or 'file'.",
      });
    }

    const uploadedResults = [];
    const createdFileIds = [];

    try {
      for (const file of files) {
        const result = await uploadImage({
          buffer: file.buffer,
          originalName: file.originalname,
          mimeType: file.verifiedMimeType || file.mimetype,
          folder: MEDIA_FOLDERS.ATTACHMENTS,
          tags: ["attachment", "task", req.user._id.toString()],
        });

        createdFileIds.push(result.fileId);

        uploadedResults.push({
          fileId: result.fileId,
          fileName: file.originalname,
          name: file.originalname,
          fileUrl: result.url,
          url: result.url,
          fileType: file.fileCategory || "document",
          type: file.fileCategory || "document",
          mimeType: file.verifiedMimeType || file.mimetype,
          fileSize: file.size || result.size,
          thumbnailUrl:
            result.thumbnailUrl ||
            (file.fileCategory === "image" ? result.url : ""),
          uploadedBy: req.user._id,
          uploadedAt: new Date(),
        });
      }

      return res.status(200).json({
        success: true,
        message: `${uploadedResults.length} file(s) uploaded successfully`,
        data: uploadedResults,
        attachments: uploadedResults,
      });
    } catch (uploadError) {
      // Clean up any files successfully uploaded during this batch before failure occurred
      for (const fId of createdFileIds) {
        await safeCleanupFile(fId);
      }
      throw uploadError;
    }
  } catch (error) {
    console.error("uploadTaskAttachments error:", error.message);
    const statusCode = error.statusCode || 500;
    return res.status(statusCode).json({
      success: false,
      message:
        statusCode >= 500
          ? "Failed to upload attachments"
          : error.message || "Failed to upload attachments",
    });
  }
};

/**
 * @desc    Get all attachments for a specific task
 * @route   GET /api/tasks/:taskId/attachments
 * @access  Private
 */
export const getTaskAttachments = async (req, res) => {
  try {
    const { taskId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(taskId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid task ID format",
      });
    }

    const task = await TaskModel.findById(taskId)
      .populate("project", "manager owner members")
      .populate("attachments.uploadedBy", "name email avatar username");

    if (!task) {
      return res.status(404).json({
        success: false,
        message: "Task not found",
      });
    }

    // Access authorization
    if (!canAccessTask(task, req.user, task.project)) {
      return res.status(403).json({
        success: false,
        message: task.project
          ? "You are not authorized to view this task's attachments"
          : "You are not authorized to view this individual task's attachments",
      });
    }

    return res.status(200).json({
      success: true,
      count: task.attachments?.length || 0,
      attachments: task.attachments || [],
      data: task.attachments || [],
    });
  } catch (error) {
    console.error("getTaskAttachments error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error retrieving task attachments",
    });
  }
};

/**
 * @desc    Upload & attach files directly to an existing task
 * @route   POST /api/tasks/:taskId/attachments
 * @access  Private (Task Assignee, Creator, Project Manager, or Admin)
 */
export const attachFilesToTask = async (req, res) => {
  let createdFileIds = [];

  try {
    const { taskId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(taskId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid task ID format",
      });
    }

    const task = await TaskModel.findById(taskId);
    if (!task) {
      return res.status(404).json({
        success: false,
        message: "Task not found",
      });
    }

    let project = null;
    if (task.project) {
      project = await ProjectModel.findById(task.project);
      if (!project || !canViewProject(project, req.user)) {
        return res.status(403).json({
          success: false,
          message: "You are not authorized to modify tasks in this project",
        });
      }
    }

    if (!canEditTask(task, req.user, project)) {
      return res.status(403).json({
        success: false,
        message:
          project && isProjectViewer(project, req.user)
            ? "Viewers have read-only permissions and cannot attach files to tasks"
            : "You are not authorized to attach files to this task",
      });
    }

    const files =
      req.uploadedAttachments ||
      (req.files
        ? Array.isArray(req.files)
          ? req.files
          : Object.values(req.files).flat()
        : req.file
          ? [req.file]
          : []);

    if (!files || files.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No files provided to attach",
      });
    }

    const newAttachments = [];

    for (const file of files) {
      const result = await uploadImage({
        buffer: file.buffer,
        originalName: file.originalname,
        mimeType: file.verifiedMimeType || file.mimetype,
        folder: MEDIA_FOLDERS.ATTACHMENTS,
        tags: ["attachment", "task", taskId, req.user._id.toString()],
      });

      createdFileIds.push(result.fileId);

      newAttachments.push({
        fileId: result.fileId,
        fileName: file.originalname,
        name: file.originalname,
        fileUrl: result.url,
        url: result.url,
        fileType: file.fileCategory || "document",
        type: file.fileCategory || "document",
        mimeType: file.verifiedMimeType || file.mimetype,
        fileSize: file.size || result.size,
        thumbnailUrl:
          result.thumbnailUrl ||
          (file.fileCategory === "image" ? result.url : ""),
        uploadedBy: req.user._id,
        uploadedAt: new Date(),
      });
    }

    // Persist new attachments to Task in database atomically to avoid concurrent save VersionErrors
    if (typeof TaskModel.findByIdAndUpdate === "function") {
      try {
        await TaskModel.findByIdAndUpdate(task._id, {
          $push: { attachments: { $each: newAttachments } },
        });
      } catch {
        task.attachments.push(...newAttachments);
        await task.save();
      }
    } else {
      task.attachments.push(...newAttachments);
      await task.save();
    }

    const populated = await TaskModel.findById(task._id)
      .populate("project", "name key color themeColor status category")
      .populate("creator", "name email avatar username jobTitle")
      .populate("assignees", "name email avatar username jobTitle role")
      .populate("mentions", "name email avatar username");

    return res.status(200).json({
      success: true,
      message: `${newAttachments.length} file(s) attached successfully`,
      newAttachments,
      attachments: populated.attachments,
      task: populated,
      data: populated,
    });
  } catch (error) {
    // Two-Phase Rollback: delete ImageKit files if DB save fails
    for (const fId of createdFileIds) {
      await safeCleanupFile(fId);
    }

    console.error("attachFilesToTask error:", error.message);
    const statusCode = error.statusCode || 500;
    return res.status(statusCode).json({
      success: false,
      message:
        statusCode >= 500
          ? "Failed to attach files to task"
          : error.message || "Failed to attach files to task",
    });
  }
};

/**
 * @desc    Delete a single attachment from a task
 * @route   DELETE /api/tasks/:taskId/attachments/:attachmentId
 * @access  Private (Task Creator, Attachment Uploader, Project Manager, or Admin)
 */
export const deleteTaskAttachment = async (req, res) => {
  try {
    const { taskId, attachmentId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(taskId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid task ID format",
      });
    }

    const task = await TaskModel.findById(taskId);
    if (!task) {
      return res.status(404).json({
        success: false,
        message: "Task not found",
      });
    }

    // Find attachment by MongoDB _id or ImageKit fileId
    const targetAttachment = (task.attachments || []).find(
      (a) =>
        a._id?.toString() === attachmentId ||
        a.fileId === attachmentId ||
        a.id === attachmentId,
    );

    if (!targetAttachment) {
      return res.status(404).json({
        success: false,
        message: "Attachment not found on this task",
      });
    }

    // Authorization: Platform Admin, Task Creator, Project Manager/Owner, or the user who uploaded the attachment
    let project = null;
    if (task.project) {
      project = await ProjectModel.findById(task.project);
      if (!project || !canViewProject(project, req.user)) {
        return res.status(403).json({
          success: false,
          message:
            "You are not authorized to delete attachments in this project",
        });
      }
      if (isProjectViewer(project, req.user)) {
        return res.status(403).json({
          success: false,
          message:
            "Viewers have read-only permissions and cannot delete attachments",
        });
      }
    }

    const isAdmin = req.user.role === "admin";
    const isTaskCreator =
      (task.creator?._id || task.creator)?.toString() ===
      req.user._id.toString();
    const isProjectManager = project && canManageProject(project, req.user);
    const isUploader =
      (
        targetAttachment.uploadedBy?._id || targetAttachment.uploadedBy
      )?.toString() === req.user._id.toString();

    if (!isAdmin && !isTaskCreator && !isProjectManager && !isUploader) {
      return res.status(403).json({
        success: false,
        message:
          "You are not authorized to remove this attachment. Only the uploader, task creator, project manager, or admin can delete it.",
      });
    }

    const fileIdToDelete = targetAttachment.fileId;

    // Remove attachment from task document
    task.attachments = task.attachments.filter(
      (a) => a._id?.toString() !== targetAttachment._id?.toString(),
    );

    try {
      await task.save();
    } catch (saveErr) {
      if (
        saveErr.name === "VersionError" ||
        saveErr.message?.includes("No matching document found")
      ) {
        if (typeof TaskModel.findByIdAndUpdate === "function") {
          await TaskModel.findByIdAndUpdate(task._id, {
            $pull: { attachments: { _id: targetAttachment._id } },
          });
        }
      } else {
        throw saveErr;
      }
    }

    // Verify no other task references this ImageKit file before deleting
    if (fileIdToDelete) {
      try {
        const refCount = await TaskModel.countDocuments({
          _id: { $ne: task._id },
          "attachments.fileId": fileIdToDelete,
        });
        if (refCount === 0) {
          await deleteImage(fileIdToDelete);
        }
      } catch (imgKitErr) {
        console.warn(
          `ImageKit deletion failed for attachment ${fileIdToDelete}:`,
          imgKitErr.message,
        );
      }
    }

    const populated = await TaskModel.findById(task._id)
      .populate("project", "name key color themeColor status category")
      .populate("creator", "name email avatar username jobTitle")
      .populate("assignees", "name email avatar username jobTitle role")
      .populate("mentions", "name email avatar username");

    return res.status(200).json({
      success: true,
      message: "Attachment removed successfully",
      attachments: populated.attachments,
      task: populated,
    });
  } catch (error) {
    console.error("deleteTaskAttachment error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error deleting attachment",
    });
  }
};

/**
 * @desc    Delete orphan or pre-uploaded attachment by fileId (e.g. removed in Create Task form before submission)
 * @route   DELETE /api/tasks/attachments/:fileId
 * @access  Private
 */
export const deleteOrphanAttachment = async (req, res) => {
  try {
    const { fileId } = req.params;

    if (!fileId) {
      return res.status(400).json({
        success: false,
        message: "File ID is required",
      });
    }

    // IDOR Protection: Verify user is authorized to delete this file
    const authCheck = await checkFileDeletionAuthorization(fileId, req.user);
    if (!authCheck.authorized) {
      return res.status(403).json({
        success: false,
        message:
          authCheck.reason ||
          "You are not authorized to delete this attachment",
      });
    }

    // Check if file is linked to any task
    const referencingTask = await TaskModel.findOne({
      "attachments.fileId": fileId,
    });

    if (referencingTask) {
      referencingTask.attachments = referencingTask.attachments.filter(
        (a) => a.fileId !== fileId,
      );
      await referencingTask.save();
    }

    // If not referenced in any other task, clean up from ImageKit
    const otherRefCount = await TaskModel.countDocuments({
      "attachments.fileId": fileId,
    });

    if (otherRefCount === 0) {
      await deleteImage(fileId);
    }

    return res.status(200).json({
      success: true,
      message: "Attachment deleted successfully from ImageKit",
    });
  } catch (error) {
    console.error("deleteOrphanAttachment error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to delete attachment",
    });
  }
};
