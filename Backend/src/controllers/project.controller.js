import mongoose from "mongoose";
import ProjectModel from "../models/project.model.js";
import UserModel from "../models/user.model.js";
import TaskModel from "../models/task.model.js";
import TaskLogModel from "../models/taskLog.model.js";
import CommentModel from "../models/comment.model.js";
import NotificationModel from "../models/notification.model.js";
import { recordSystemAuditLog } from "../services/adminMonitoring.service.js";
import { safeCleanupFile } from "../services/imagekit.service.js";
import { deleteProjectDocumentsCascade } from "../services/fileStorage.service.js";
import { escapeRegex } from "../utils/regex.util.js";
import { parsePagination } from "../utils/controller.util.js";
import {
  normalizeMemberTags,
  normalizeProjectRole,
} from "../utils/projectMember.util.js";
import {
  canViewProject,
  canManageProject,
  isProjectViewer,
  buildPersonalProjectQuery,
} from "../services/policy.service.js";
import {
  notifyProjectCreated,
  notifyProjectUpdated,
  notifyProjectMemberAdded,
} from "../services/project-notification-email.service.js";

/**
 * Pure JS serializer replicating projectSchema.toJSON for .lean() documents
 */
export const serializeLeanProject = (doc) => {
  if (!doc || typeof doc !== "object") return doc;
  if (typeof doc.toJSON === "function") return doc.toJSON();

  const ret = { ...doc };
  ret.id = ret.id || ret._id;
  ret.themeColor = ret.themeColor || ret.color || "#4361EE";
  ret.color = ret.color || ret.themeColor || "#4361EE";
  if (Array.isArray(ret.members)) {
    ret.members = ret.members
      .filter((m) => m && m.user !== null)
      .map((m) => {
      if (m && m.user && typeof m.user === "object") {
        const rawTags = normalizeMemberTags(m);
        const displayRole = Array.isArray(m.projectRole)
          ? m.projectRole.join(", ")
          : typeof m.projectRole === "string"
          ? m.projectRole
          : rawTags.join(", ");

        return {
          id: m.user._id || m.user.id,
          _id: m.user._id || m.user.id,
          name: m.user.name,
          email: m.user.email,
          username: m.user.username,
          avatar: m.user.avatar,
          role: m.role || "Member",
          projectRole: displayRole,
          projectRoles: rawTags,
          tags: rawTags,
          joinedAt: m.joinedAt,
          user: m.user,
        };
      }
      return m;
    });
  }
  return ret;
};

/**
 * Helper to compute task statistics for projects
 */
const attachTaskStats = async (projects) => {
  if (!projects || projects.length === 0) return [];
  const projectIds = projects.map((p) => p._id);

  const stats = await TaskModel.aggregate([
    { $match: { project: { $in: projectIds } } },
    {
      $group: {
        _id: "$project",
        totalTasks: { $sum: 1 },
        completedTasks: {
          $sum: {
            $cond: [
              { $in: ["$status", ["COMPLETED", "Completed", "Done"]] },
              1,
              0,
            ],
          },
        },
      },
    },
  ]);

  const statsMap = new Map();
  stats.forEach((s) => {
    statsMap.set(s._id.toString(), s);
  });

  return projects.map((project) => {
    const json = serializeLeanProject(project);
    const stat = statsMap.get(project._id.toString()) || {
      totalTasks: 0,
      completedTasks: 0,
    };
    const progress =
      stat.totalTasks > 0
        ? Math.round((stat.completedTasks / stat.totalTasks) * 100)
        : json.progress || 0;

    return {
      ...json,
      tasksCount: stat.totalTasks,
      completedTasksCount: stat.completedTasks,
      progress,
      membersCount: json.members?.length || 0,
    };
  });
};

/**
 * @desc    Create new project
 * @route   POST /api/projects
 * @access  Private
 */
export const createProject = async (req, res) => {
  try {
    const {
      name,
      key,
      description,
      category,
      status,
      priority,
      color,
      startDate,
      dueDate,
      endDate,
      budget,
      members,
    } = req.body || {};

    if (typeof name !== "string" || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Project name is required",
      });
    }

    // Format members if passed as array of user IDs or objects
    const initialMembers = [
      {
        user: req.user._id,
        role: "Owner",
        projectRole: "Project Owner",
        tags: ["Project Owner"],
        joinedAt: new Date(),
      },
    ];

    if (Array.isArray(members) && members.length > 0) {
      // PERF-01: Collect unique valid user IDs to eliminate N+1 query loop
      const memberMap = new Map();
      for (const m of members) {
        const userId = typeof m === "string" ? m : m.id || m._id || m.user;
        if (
          userId &&
          mongoose.Types.ObjectId.isValid(userId) &&
          userId.toString() !== req.user._id.toString() &&
          !memberMap.has(userId.toString())
        ) {
          memberMap.set(userId.toString(), m);
        }
      }

      if (memberMap.size > 0) {
        const uniqueIds = Array.from(memberMap.keys());
        const existingUsers = await UserModel.find({ _id: { $in: uniqueIds } }).select("_id");
        const existingUserSet = new Set(existingUsers.map((u) => u._id.toString()));

        for (const [userIdStr, m] of memberMap.entries()) {
          if (existingUserSet.has(userIdStr)) {
            const memberTags = normalizeMemberTags(m);
            let assignedRole = normalizeProjectRole(m.role, "Member");

            // Non-platform-admins cannot assign Owner role to other members during project creation
            if (
              (assignedRole || "").toLowerCase() === "owner" &&
              req.user.role !== "admin"
            ) {
              assignedRole = "Admin";
            }

            initialMembers.push({
              user: new mongoose.Types.ObjectId(userIdStr),
              role: assignedRole,
              projectRole: memberTags,
              tags: memberTags,
              joinedAt: new Date(),
            });
          }
        }
      }
    }

    const project = await ProjectModel.create({
      name: name.trim(),
      key: key || name.trim().slice(0, 3).toUpperCase(),
      description: description || "",
      category: category || "Web Application",
      status: status || "ACTIVE",
      priority: priority || "MEDIUM",
      color: color || "#4361EE",
      manager: req.user._id,
      owner: req.user._id,
      startDate: startDate || new Date(),
      dueDate: dueDate || endDate,
      endDate: endDate || dueDate,
      budget: Number(budget) || 0,
      members: initialMembers,
    });

    const populated = await ProjectModel.findById(project._id)
      .populate("manager", "name email avatar username jobTitle")
      .populate("owner", "name email avatar username jobTitle")
      .populate("members.user", "name email avatar username jobTitle");

    const [withStats] = await attachTaskStats([populated]);

    await recordSystemAuditLog({
      actor: req.user,
      action: "created a new project",
      resource: project.name,
      category: "Projects",
    });

    // Notify all project members of the new project (non-blocking;
    // delivery failures never roll back the project creation).
    notifyProjectCreated(populated, req.user);

    return res.status(201).json({
      success: true,
      message: "Project created successfully",
      project: withStats,
      data: withStats,
    });
  } catch (error) {
    console.error("createProject error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error creating project",
    });
  }
};

/**
 * @desc    Get all accessible projects
 * @route   GET /api/projects
 * @access  Private
 */
export const getProjects = async (req, res) => {
  try {
    const {
      search: rawSearch,
      status: rawStatus,
      category: rawCategory,
      priority: rawPriority,
      sort: rawSort,
      scope: rawScope,
    } = req.query || {};

    const search = typeof rawSearch === "string" ? rawSearch.trim() : "";
    const status = typeof rawStatus === "string" ? rawStatus.trim() : "";
    const category = typeof rawCategory === "string" ? rawCategory.trim() : "";
    const priority = typeof rawPriority === "string" ? rawPriority.trim() : "";
    const sort = typeof rawSort === "string" ? rawSort.trim() : "";
    const scope = typeof rawScope === "string" ? rawScope.trim() : "";

    let query = {};

    // When scope=mine/personal/accessible, enforce personal membership even for Admin & Manager.
    // Otherwise admins see all; managers & members only see projects they manage/own/belong to.
    if (
      req.personalScope?.isPersonalScope ||
      req.personalScope?.isProjectTasksScope ||
      scope === "mine" ||
      scope === "personal" ||
      scope === "accessible" ||
      req.user.role !== "admin"
    ) {
      query = req.personalScope?.projectQuery || buildPersonalProjectQuery(req.user);
    }

    // Status filter
    if (status && status !== "ALL") {
      const normalizedStatus = escapeRegex(status);
      query.status = { $regex: new RegExp(`^${normalizedStatus}$`, "i") };
    }

    // Category filter
    if (category && category !== "ALL") {
      const normalizedCategory = escapeRegex(category);
      query.category = { $regex: new RegExp(normalizedCategory, "i") };
    }

    // Priority filter
    if (priority && priority !== "ALL") {
      const normalizedPriority = escapeRegex(priority);
      query.priority = { $regex: new RegExp(`^${normalizedPriority}$`, "i") };
    }

    // Search filter
    if (search) {
      const s = escapeRegex(search);
      query.$and = query.$and || [];
      query.$and.push({
        $or: [
          { name: { $regex: s, $options: "i" } },
          { key: { $regex: s, $options: "i" } },
          { description: { $regex: s, $options: "i" } },
          { category: { $regex: s, $options: "i" } },
        ],
      });
    }

    let sortOption = { createdAt: -1 };
    if (sort === "name") sortOption = { name: 1 };
    if (sort === "dueDate") sortOption = { dueDate: 1 };
    if (sort === "progress") sortOption = { progress: -1 };

    // PERF-03: Paginate list query with sensible boundaries
    const { pageNum, limitNum, skip } = parsePagination(req.query);

    const [total, projects] = await Promise.all([
      ProjectModel.countDocuments(query),
      ProjectModel.find(query)
        .select(
          "name key description category status priority color themeColor manager owner members coverImage coverImageFileId startDate dueDate endDate progress budget createdAt updatedAt"
        )
        .populate("manager", "name email avatar username jobTitle")
        .populate("owner", "name email avatar username jobTitle")
        .populate("members.user", "name email avatar username jobTitle")
        .sort(sortOption)
        .skip(skip)
        .limit(limitNum)
        .lean(),
    ]);

    const enriched = await attachTaskStats(projects);

    return res.status(200).json({
      success: true,
      count: enriched.length,
      projects: enriched,
      data: enriched,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  } catch (error) {
    console.error("getProjects error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error fetching projects",
    });
  }
};

/**
 * @desc    Get single project by ID
 * @route   GET /api/projects/:projectId
 * @access  Private
 */
export const getProjectById = async (req, res) => {
  try {
    const projectId = req.params.projectId || req.params.id;

    if (!mongoose.Types.ObjectId.isValid(projectId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid project ID format",
      });
    }

    const project = await ProjectModel.findById(projectId)
      .populate("manager", "name email avatar username jobTitle")
      .populate("owner", "name email avatar username jobTitle")
      .populate("members.user", "name email avatar username jobTitle");

    if (!project) {
      return res.status(404).json({
        success: false,
        message: "Project not found",
      });
    }

    if (!canViewProject(project, req.user)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to view this project",
      });
    }

    const [enriched] = await attachTaskStats([project]);

    return res.status(200).json({
      success: true,
      project: enriched,
      data: enriched,
    });
  } catch (error) {
    console.error("getProjectById error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error fetching project",
    });
  }
};

/**
 * @desc    Update project
 * @route   PATCH /api/projects/:projectId (also PUT)
 * @access  Private
 */
export const updateProject = async (req, res) => {
  try {
    const projectId = req.params.projectId || req.params.id;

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

    const isSystemAdmin = req.user.role === "admin";
    const isProjectOwnerOrManager =
      project.owner?.toString() === req.user._id.toString() ||
      project.manager?.toString() === req.user._id.toString() ||
      project.members?.some(
        (m) =>
          (m.user?._id || m.user?.id || m.user || m.id || m._id)?.toString() ===
            req.user._id.toString() &&
          (m.role || "").toLowerCase() === "owner"
      );

    if (!canManageProject(project, req.user)) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to update this project. Only Admins and Project Managers can update projects.",
      });
    }

    const allowedUpdates = [
      "name",
      "key",
      "description",
      "category",
      "status",
      "priority",
      "color",
      "themeColor",
      "startDate",
      "dueDate",
      "endDate",
      "budget",
    ];

    // Capture previous values for meaningful-change email notifications.
    const previousValues = {};
    for (const field of allowedUpdates) {
      previousValues[field] = project[field];
    }

    allowedUpdates.forEach((field) => {
      if (req.body[field] !== undefined) {
        project[field] = req.body[field];
      }
    });

    if (req.body.dueDate !== undefined && req.body.endDate === undefined) {
      project.endDate = req.body.dueDate;
    } else if (req.body.endDate !== undefined && req.body.dueDate === undefined) {
      project.dueDate = req.body.endDate;
    }

    if (req.body.color !== undefined && req.body.themeColor === undefined) {
      project.themeColor = req.body.color;
    } else if (req.body.themeColor !== undefined && req.body.color === undefined) {
      project.color = req.body.themeColor;
    }

    if (Array.isArray(req.body.members)) {
      const updatedMembers = [];
      const ownerId = project.owner?.toString() || project.manager?.toString();

      // Ensure project owner/manager is preserved
      const hasOwnerInPayload = req.body.members.some((m) => {
        const uid =
          typeof m === "string"
            ? m
            : m.id || m._id || m.user?._id || m.user?.id || m.user;
        return uid?.toString() === ownerId;
      });

      if (!hasOwnerInPayload && ownerId) {
        const existingOwner = project.members.find((m) => {
          const uid = m.user?._id?.toString() || m.user?.toString();
          return uid === ownerId;
        });
        if (existingOwner) {
          updatedMembers.push(existingOwner);
        } else {
          updatedMembers.push({
            user: ownerId,
            role: "Owner",
            projectRole: ["Project Owner"],
            tags: ["Project Owner"],
            joinedAt: project.createdAt || new Date(),
          });
        }
      }

      for (const m of req.body.members) {
        const userId =
          typeof m === "string"
            ? m
            : m.id || m._id || m.user?._id || m.user?.id || m.user;

        if (userId && mongoose.Types.ObjectId.isValid(userId)) {
          // Avoid duplicate entries
          const alreadyAdded = updatedMembers.some((existing) => {
            const uid =
              existing.user?._id?.toString() || existing.user?.toString();
            return uid === userId.toString();
          });
          if (alreadyAdded) continue;

          const existingMember = project.members.find((em) => {
            const uid = em.user?._id?.toString() || em.user?.toString();
            return uid === userId.toString();
          });

          const rawRoles =
            Array.isArray(m.tags) && m.tags.length > 0
              ? m.tags
              : Array.isArray(m.projectRoles) && m.projectRoles.length > 0
              ? m.projectRoles
              : Array.isArray(m.projectRole) && m.projectRole.length > 0
              ? m.projectRole
              : typeof m.projectRole === "string" && m.projectRole.includes(",")
              ? m.projectRole
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean)
              : m.projectRole
              ? [m.projectRole]
              : existingMember?.tags && existingMember.tags.length > 0
              ? existingMember.tags
              : existingMember?.projectRole
              ? Array.isArray(existingMember.projectRole)
                ? existingMember.projectRole
                : [existingMember.projectRole]
              : ["Contributor"];

          const validProjectRoles = ["Owner", "Admin", "Member", "Viewer"];
          const normalizedIncomingRole = m.role
            ? validProjectRoles.find((r) => r.toLowerCase() === m.role.toLowerCase().trim())
            : null;
          let assignedRole =
            normalizedIncomingRole ||
            existingMember?.role ||
            (userId.toString() === ownerId ? "Owner" : "Member");
          if (assignedRole && !validProjectRoles.includes(assignedRole)) {
            assignedRole = "Member";
          }

          // Prevent project Admins from assigning "Owner"
          if (
            assignedRole === "Owner" &&
            !isSystemAdmin &&
            !isProjectOwnerOrManager &&
            (existingMember?.role || "").toLowerCase() !== "owner" &&
            userId.toString() !== ownerId
          ) {
            return res.status(403).json({
              success: false,
              message: "Only the project owner or a platform administrator can assign the Owner role.",
            });
          }

          // Prevent project Admins from demoting the owner or modifying the owner's role
          const isTargetOwner =
            userId.toString() === ownerId ||
            (existingMember?.role || "").toLowerCase() === "owner";

          if (isTargetOwner && m.role && (m.role || "").toLowerCase() !== "owner" && !isSystemAdmin && !isProjectOwnerOrManager) {
            return res.status(403).json({
              success: false,
              message: "Only the project owner or a platform administrator can modify the Owner's role.",
            });
          }

          updatedMembers.push({
            user: userId,
            role: assignedRole,
            projectRole: rawRoles,
            tags: rawRoles,
            joinedAt: existingMember?.joinedAt || new Date(),
          });
        }
      }

      project.members = updatedMembers;
    }

    await project.save();

    const populated = await ProjectModel.findById(projectId)
      .populate("manager", "name email avatar username jobTitle")
      .populate("owner", "name email avatar username jobTitle")
      .populate("members.user", "name email avatar username jobTitle");

    const [enriched] = await attachTaskStats([populated]);

    // Notify members of meaningful project changes (non-blocking;
    // no changes = no email; delivery failures never roll back the update).
    notifyProjectUpdated(populated, previousValues, req.user, [
      "name",
      "description",
      "status",
      "priority",
      "dueDate",
      "budget",
    ], [req.user._id.toString()]);

    return res.status(200).json({
      success: true,
      message: "Project updated successfully",
      project: enriched,
      data: enriched,
    });
  } catch (error) {
    console.error("updateProject error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error updating project",
    });
  }
};

/**
 * @desc    Delete or archive project
 * @route   DELETE /api/projects/:projectId
 * @access  Private
 */
export const deleteProject = async (req, res) => {
  try {
    const projectId = req.params.projectId || req.params.id;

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

    const isSystemAdmin = req.user.role === "admin";
    const isProjectOwnerOrManager =
      project.owner?.toString() === req.user._id.toString() ||
      project.manager?.toString() === req.user._id.toString() ||
      project.members?.some(
        (m) =>
          (m.user?._id || m.user?.id || m.user || m.id || m._id)?.toString() ===
            req.user._id.toString() &&
          (m.role || "").toLowerCase() === "owner"
      );

    if (!isSystemAdmin && !isProjectOwnerOrManager) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to delete this project. Only the project owner or a platform administrator can delete this project.",
      });
    }

    // Collect attachment & cover fileIds before cascade deleting
    const projectTasks = await TaskModel.find({ project: projectId }).select("attachments.fileId");
    const attachmentFileIds = [
      ...new Set(
        (projectTasks || [])
          .flatMap((t) => t.attachments || [])
          .map((a) => a?.fileId)
          .filter(Boolean)
      ),
    ];

    // Delete all connected tasks, comments, notifications, and the project
    await Promise.all([
      TaskModel.deleteMany({ project: projectId }),
      ...(mongoose.connection?.readyState === 1
        ? [TaskLogModel.deleteMany({ projectId })]
        : []),
      CommentModel.deleteMany({ project: projectId }),
      NotificationModel.deleteMany({ relatedProject: projectId }),
    ]);
    await ProjectModel.findByIdAndDelete(projectId);
    await deleteProjectDocumentsCascade(projectId);

    const reason = String(req.body?.reason || "").trim();
    await recordSystemAuditLog({
      actor: req.user,
      action: reason ? `deleted project (${reason})` : "deleted project",
      resource: project.name,
      category: "Projects",
    });

    // Clean up project cover and unreferenced task attachments in ImageKit
    if (project.coverImageFileId) {
      await safeCleanupFile(project.coverImageFileId);
    }
    for (const fileId of attachmentFileIds) {
      try {
        const refCount = await TaskModel.countDocuments({ "attachments.fileId": fileId });
        if (refCount === 0) {
          await safeCleanupFile(fileId);
        }
      } catch (cleanupErr) {
        console.warn(`Could not delete attachment ${fileId} on project delete:`, cleanupErr.message);
      }
    }

    return res.status(200).json({
      success: true,
      message: `Project "${project.name}" and its associated tasks have been deleted.`,
    });
  } catch (error) {
    console.error("deleteProject error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error deleting project",
    });
  }
};

/**
 * @desc    Get project members
 * @route   GET /api/projects/:projectId/members
 * @access  Private
 */
export const getProjectMembers = async (req, res) => {
  try {
    const projectId = req.params.projectId || req.params.id;

    if (!mongoose.Types.ObjectId.isValid(projectId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid project ID format",
      });
    }

    const project = await ProjectModel.findById(projectId).populate(
      "members.user",
      "name email avatar username jobTitle"
    );

    if (!project) {
      return res.status(404).json({
        success: false,
        message: "Project not found",
      });
    }

    if (!canViewProject(project, req.user)) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to view this project's members",
      });
    }

    const json = project.toJSON();

    return res.status(200).json({
      success: true,
      count: json.members?.length || 0,
      members: json.members || [],
      data: json.members || [],
    });
  } catch (error) {
    console.error("getProjectMembers error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error fetching project members",
    });
  }
};

/**
 * @desc    Add member to project
 * @route   POST /api/projects/:projectId/members
 * @access  Private
 */
export const addProjectMember = async (req, res) => {
  try {
    const projectId = req.params.projectId || req.params.id;
    const { userId, email, role = "Member", projectRole = "Contributor" } =
      req.body || {};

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

    if (!canManageProject(project, req.user)) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to add members to this project",
      });
    }

    // Locate user by userId or email
    let targetUser = null;
    if (userId && mongoose.Types.ObjectId.isValid(userId)) {
      targetUser = await UserModel.findById(userId);
    } else if (typeof email === "string" && email.trim()) {
      targetUser = await UserModel.findOne({
        email: email.trim().toLowerCase(),
      });
    }

    if (!targetUser) {
      return res.status(404).json({
        success: false,
        message: "Registered user not found with provided ID or email",
      });
    }

    // Check duplicate membership
    const alreadyMember = project.members.some((m) => {
      const uid = m.user?._id?.toString() || m.user?.toString();
      return uid === targetUser._id.toString();
    });

    if (alreadyMember) {
      return res.status(409).json({
        success: false,
        message: `${targetUser.name} is already a member of this project`,
      });
    }

    // Validate role
    const validRoles = ["Owner", "Admin", "Member", "Viewer"];
    const safeRole = typeof role === "string" ? role.toLowerCase().trim() : "";
    const matchedRole = validRoles.find(
      (r) => r.toLowerCase() === safeRole
    );
    const assignedRole = matchedRole || "Member";

    const isPlatformAdmin = req.user.role === "admin";
    const isOwner =
      project.owner?.toString() === req.user._id.toString() ||
      project.manager?.toString() === req.user._id.toString() ||
      project.members?.some(
        (m) =>
          (m.user?._id || m.user?.id || m.user || m.id || m._id)?.toString() ===
            req.user._id.toString() &&
          (m.role || "").toLowerCase() === "owner"
      );

    // Prevent project Admins from assigning "Owner"
    if (assignedRole === "Owner" && !isPlatformAdmin && !isOwner) {
      return res.status(403).json({
        success: false,
        message: "Only the project owner or a platform administrator can assign the Owner role.",
      });
    }

    const memberTags =
      Array.isArray(req.body.tags) && req.body.tags.length > 0
        ? req.body.tags
        : Array.isArray(req.body.projectRoles) && req.body.projectRoles.length > 0
        ? req.body.projectRoles
        : Array.isArray(projectRole) && projectRole.length > 0
        ? projectRole
        : typeof projectRole === "string" && projectRole.includes(",")
        ? projectRole
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        : projectRole
        ? [projectRole]
        : ["Contributor"];

    project.members.push({
      user: targetUser._id,
      role: assignedRole,
      projectRole: memberTags,
      tags: memberTags,
      joinedAt: new Date(),
    });

    await project.save();

    // Create notification for added user
    if (targetUser._id.toString() !== req.user._id.toString()) {
      await NotificationModel.create({
        recipient: targetUser._id,
        sender: req.user._id,
        type: "project_invite",
        title: "Added to Project",
        message: `${req.user.name} added you to the project "${project.name}" as ${assignedRole}.`,
        link: `/projects/${project._id}`,
        relatedProject: project._id,
      });
    }

    const updatedProject = await ProjectModel.findById(projectId).populate(
      "members.user",
      "name email avatar username jobTitle"
    );

    // Notify only the newly added member (non-blocking;
    // delivery failures never roll back the member addition).
    notifyProjectMemberAdded(
      updatedProject,
      { user: targetUser },
      req.user,
      assignedRole,
    );

    const json = updatedProject.toJSON();
    const addedMember = json.members.find(
      (m) => (m.id || m._id).toString() === targetUser._id.toString()
    );

    return res.status(201).json({
      success: true,
      message: `${targetUser.name} added to project`,
      member: addedMember,
      members: json.members,
      data: json.members,
    });
  } catch (error) {
    console.error("addProjectMember error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error adding member to project",
    });
  }
};

/**
 * @desc    Update project member role
 * @route   PATCH /api/projects/:projectId/members/:userId
 * @access  Private
 */
export const updateProjectMemberRole = async (req, res) => {
  try {
    const projectId = req.params.projectId || req.params.id;
    const userId = req.params.userId || req.params.memberId;
    const { role, projectRole } = req.body || {};

    if (
      !mongoose.Types.ObjectId.isValid(projectId) ||
      !mongoose.Types.ObjectId.isValid(userId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid project ID or user ID format",
      });
    }

    const project = await ProjectModel.findById(projectId);
    if (!project) {
      return res.status(404).json({
        success: false,
        message: "Project not found",
      });
    }

    if (!canManageProject(project, req.user)) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to update member roles in this project",
      });
    }

    const member = project.members.find((m) => {
      const uid = m.user?._id?.toString() || m.user?.toString();
      return uid === userId.toString();
    });

    if (!member) {
      return res.status(404).json({
        success: false,
        message: "Member not found in this project",
      });
    }

    const isPlatformAdmin = req.user.role === "admin";
    const isOwner =
      project.owner?.toString() === req.user._id.toString() ||
      project.manager?.toString() === req.user._id.toString() ||
      project.members?.some(
        (m) =>
          (m.user?._id || m.user?.id || m.user || m.id || m._id)?.toString() ===
            req.user._id.toString() &&
          (m.role || "").toLowerCase() === "owner"
      );

    const validRoles = ["Owner", "Admin", "Member", "Viewer"];
    const matchedRole =
      typeof role === "string" && role.trim()
        ? validRoles.find((r) => r.toLowerCase() === role.toLowerCase().trim())
        : null;

    // Prevent project Admins from assigning "Owner"
    if (matchedRole === "Owner" && !isPlatformAdmin && !isOwner) {
      return res.status(403).json({
        success: false,
        message: "Only the project owner or a platform administrator can assign the Owner role.",
      });
    }

    // Prevent project Admins from demoting the owner or modifying the owner's role
    const isTargetOwner =
      (member.role || "").toLowerCase() === "owner" ||
      (project.owner && project.owner.toString() === userId.toString()) ||
      (project.manager && project.manager.toString() === userId.toString());

    if (isTargetOwner && matchedRole && matchedRole !== "Owner" && !isPlatformAdmin && !isOwner) {
      return res.status(403).json({
        success: false,
        message: "Only the project owner or a platform administrator can modify the Owner's role.",
      });
    }

    if (matchedRole) {
      member.role = matchedRole;
    }

    const newRoles =
      Array.isArray(req.body.tags) && req.body.tags.length > 0
        ? req.body.tags
        : Array.isArray(req.body.projectRoles) && req.body.projectRoles.length > 0
        ? req.body.projectRoles
        : Array.isArray(projectRole) && projectRole.length > 0
        ? projectRole
        : typeof projectRole === "string" && projectRole.includes(",")
        ? projectRole
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        : projectRole !== undefined
        ? [projectRole]
        : null;

    if (newRoles !== null) {
      member.projectRole = newRoles;
      member.tags = newRoles;
    }

    await project.save();

    const updated = await ProjectModel.findById(projectId).populate(
      "members.user",
      "name email avatar username jobTitle"
    );

    return res.status(200).json({
      success: true,
      message: "Member role updated successfully",
      members: updated.toJSON().members,
      data: updated.toJSON().members,
    });
  } catch (error) {
    console.error("updateProjectMemberRole error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error updating member role",
    });
  }
};

/**
 * @desc    Remove member from project
 * @route   DELETE /api/projects/:projectId/members/:userId
 * @access  Private
 */
export const removeProjectMember = async (req, res) => {
  try {
    const projectId = req.params.projectId || req.params.id;
    const userId = req.params.userId || req.params.memberId;

    if (
      !mongoose.Types.ObjectId.isValid(projectId) ||
      !mongoose.Types.ObjectId.isValid(userId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid project ID or user ID format",
      });
    }

    const project = await ProjectModel.findById(projectId);
    if (!project) {
      return res.status(404).json({
        success: false,
        message: "Project not found",
      });
    }

    if (!canManageProject(project, req.user)) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to remove members from this project",
      });
    }

    // Safety: Cannot remove the project owner/manager
    const ownerId = project.manager?.toString() || project.owner?.toString();
    if (ownerId === userId.toString()) {
      return res.status(400).json({
        success: false,
        message: "Cannot remove the project owner from the project",
      });
    }

    const isSystemAdmin = req.user.role === "admin";
    const isProjectOwnerOrManager =
      project.owner?.toString() === req.user._id.toString() ||
      project.manager?.toString() === req.user._id.toString() ||
      project.members?.some(
        (m) =>
          (m.user?._id || m.user?.id || m.user || m.id || m._id)?.toString() ===
            req.user._id.toString() &&
          (m.role || "").toLowerCase() === "owner"
      );

    const targetMember = project.members.find((m) => {
      const uid = (m.user?._id || m.user?.id || m.user || m.id || m._id)?.toString();
      return uid === userId.toString();
    });

    if (targetMember && (targetMember.role || "").toLowerCase() === "owner" && !isSystemAdmin && !isProjectOwnerOrManager) {
      return res.status(403).json({
        success: false,
        message: "Only the project owner or a platform administrator can remove an Owner.",
      });
    }

    project.members = project.members.filter((m) => {
      if (!m || !m.user) return false;
      const uid = m.user?._id?.toString() || m.user?.toString();
      const subdocId = m._id?.toString();
      return uid !== userId.toString() && subdocId !== userId.toString();
    });

    await project.save();

    // Remove user as assignee from project tasks
    await TaskModel.updateMany(
      { project: projectId },
      { $pull: { assignees: userId } }
    );

    const updated = await ProjectModel.findById(projectId).populate(
      "members.user",
      "name email avatar username jobTitle"
    );

    return res.status(200).json({
      success: true,
      message: "Member removed from project",
      members: updated.toJSON().members,
      data: updated.toJSON().members,
    });
  } catch (error) {
    console.error("removeProjectMember error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error removing member from project",
    });
  }
};

/**
 * @desc    Get eligible users to add as project members
 * @route   GET /api/projects/:projectId/eligible-members
 * @access  Private
 */
export const getEligibleMembers = async (req, res) => {
  try {
    const projectId = req.params.projectId || req.params.id;
    const { search } = req.query || {};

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

    // BUG-10: Verify caller is an authorized member or manager of this project
    if (!canViewProject(project, req.user)) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to view eligible members for this project",
      });
    }

    const existingMemberIds = (project.members || [])
      .map((m) => (m.user?._id || m.user)?.toString())
      .filter(Boolean);

    const query = {
      _id: { $nin: existingMemberIds },
      isActive: true,
    };

    if (typeof search === "string" && search.trim()) {
      const s = escapeRegex(search.trim());
      query.$or = [
        { name: { $regex: s, $options: "i" } },
        { email: { $regex: s, $options: "i" } },
        { username: { $regex: s, $options: "i" } },
      ];
    }

    const eligibleUsers = await UserModel.find(query)
      .select("name email avatar username jobTitle role")
      .limit(50);

    return res.status(200).json({
      success: true,
      count: eligibleUsers.length,
      users: eligibleUsers,
      data: eligibleUsers,
    });
  } catch (error) {
    console.error("getEligibleMembers error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error fetching eligible members",
    });
  }
};
