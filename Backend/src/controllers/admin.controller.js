import mongoose from "mongoose";
import UserModel from "../models/user.model.js";
import Invitation from "../models/invitation.model.js";
import AuditLogModel from "../models/auditLog.model.js";
import TaskModel from "../models/task.model.js";
import ProjectModel from "../models/project.model.js";
import { sendEmail } from "../services/email/email.service.js";
import { createInvitation } from "../services/invitation.service.js";
import { safeCleanupFile } from "../services/imagekit.service.js";
import { BRAND } from "../constants/branding.js";
import {
  buildAdminOrganizationDashboard,
  buildManagerDashboardData,
  buildWorkspaceArchiveExport,
  getAdminSystemActivityLogs,
  getOrganizationSettingsData,
  getRolePermissionsMatrix,
  getScopedAdminProjects,
  getScopedAdminTasks,
  getScopedEmployeeWorkOverview,
  getScopedOverdueTasks,
  getScopedTaskLogs,
  recordSystemAuditLog,
  recordTaskActivityLog,
  updateOrganizationSettingsData,
  updateRolePermissionMatrix,
} from "../services/adminMonitoring.service.js";
import {
  accountApprovedTemplate,
  accountDeactivatedTemplate,
  accountDetailsUpdatedTemplate,
  accountRevokedTemplate,
  roleUpdatedTemplate,
} from "../services/email/templates/user-invitation.template.js";
import config from "../config/config.js";
import { escapeRegex } from "../utils/regex.util.js";
import { parsePagination } from "../utils/controller.util.js";

const VALID_ADMIN_ROLES = ["admin", "manager", "member"];
const isSelfAccount = (targetId, currentUserId) =>
  Boolean(targetId && currentUserId && targetId === currentUserId.toString());

const isManagerRequester = (req) => req?.user?.role === "manager";
const isAdminRequester = (req) => !req?.user?.role || req.user.role === "admin";

/**
 * @desc    Get Admin Dashboard Telemetry & User Stats (or Manager-scoped stats for Manager role)
 * @route   GET /api/admin/stats
 * @access  Private / Admin or Manager
 */
export const getAdminStats = async (req, res) => {
  try {
    if (isManagerRequester(req)) {
      const dashboard = await buildManagerDashboardData(req.user);
      return res.status(200).json({
        success: true,
        stats: dashboard.summary,
        dashboard,
      });
    }

    if (!isAdminRequester(req)) {
      return res.status(403).json({
        success: false,
        message: "Access denied. Admin or Manager role required.",
      });
    }

    // PERF-02: Run independent telemetry count queries concurrently in parallel
    const [
      totalUsers,
      activeUsers,
      inactiveUsers,
      totalAdmins,
      totalMembers,
      totalManagers,
    ] = await Promise.all([
      UserModel.countDocuments({ approvalStatus: { $ne: "revoked" } }),
      UserModel.countDocuments({ isActive: true, approvalStatus: { $ne: "revoked" } }),
      UserModel.countDocuments({ isActive: false, approvalStatus: { $ne: "revoked" } }),
      UserModel.countDocuments({ role: "admin" }),
      UserModel.countDocuments({ role: "member" }),
      UserModel.countDocuments({ role: "manager" }),
    ]);

    res.status(200).json({
      success: true,
      stats: {
        totalUsers,
        activeUsers,
        inactiveUsers,
        totalAdmins,
        totalMembers,
        totalManagers,
      },
    });
  } catch (error) {
    console.error("getAdminStats error:", error.message);
    res.status(500).json({
      success: false,
      message: "Server error fetching admin statistics",
    });
  }
};

/**
 * @desc    Get all users for Admin management (with search & filter)
 * @route   GET /api/admin/users
 * @access  Private / Admin
 */
export const getAllAdminUsers = async (req, res) => {
  try {
    const { search, role, status, page, limit } = req.query || {};
    const query = {};

    if (search && search.trim()) {
      const s = escapeRegex(search.trim());
      query.$or = [
        { name: { $regex: s, $options: "i" } },
        { email: { $regex: s, $options: "i" } },
        { username: { $regex: s, $options: "i" } },
      ];
    }

    if (role && role !== "all") {
      const normalizedFilterRole = role.toLowerCase().trim();
      if (isManagerRequester(req) && normalizedFilterRole === "admin") {
        const { pageNum, limitNum } = parsePagination(req.query);
        return res.status(200).json({
          success: true,
          count: 0,
          users: [],
          pagination: { page: pageNum, limit: limitNum, total: 0, totalPages: 1 },
        });
      }
      query.role = normalizedFilterRole;
    } else if (isManagerRequester(req)) {
      query.role = { $ne: "admin" };
    }

    if (status && status !== "all") {
      if (status === "pending") {
        query.approvalStatus = "pending";
      } else if (status === "active") {
        query.isActive = true;
        query.approvalStatus = "approved";
      } else if (status === "inactive") {
        query.isActive = false;
        query.approvalStatus = { $ne: "revoked" };
      } else if (status === "revoked") {
        query.approvalStatus = "revoked";
      }
    } else {
      query.approvalStatus = { $ne: "revoked" };
    }

    // PERF-03: Paginate list query with sensible boundaries
    const { pageNum, limitNum, skip } = parsePagination(req.query);

    const [total, users] = await Promise.all([
      UserModel.countDocuments(query),
      UserModel.find(query)
        .select("-password -refreshToken -resetPasswordToken -resetPasswordExpires")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum),
    ]);

    const formattedUsers = users.map((u) => {
      const userObj = u.toObject ? u.toObject() : { ...u };
      if (!userObj.isActive) {
        userObj.status = "inactive";
      } else if (userObj.approvalStatus === "revoked") {
        userObj.status = "revoked";
      } else if (userObj.approvalStatus === "pending") {
        userObj.status = "pending";
      } else {
        userObj.status = "active";
      }
      return userObj;
    });

    res.status(200).json({
      success: true,
      count: formattedUsers.length,
      users: formattedUsers,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  } catch (error) {
    console.error("getAllAdminUsers error:", error.message);
    res.status(500).json({
      success: false,
      message: "Server error fetching users list",
    });
  }
};

/**
 * @desc    Change a user's role (promote/demote: admin, user, manager, member)
 * @route   PATCH /api/admin/users/:id/role
 * @access  Private / Admin
 */
export const updateUserRole = async (req, res) => {
  try {
    if (!isAdminRequester(req)) {
      return res.status(403).json({
        success: false,
        message: "Only administrators can modify system roles.",
      });
    }

    const { role } = req.body;
    const { id } = req.params;

    if (!role) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid role ('admin', 'manager', or 'member')",
      });
    }

    const normalizedRole = role.toLowerCase().trim();

    if (!VALID_ADMIN_ROLES.includes(normalizedRole)) {
      return res.status(400).json({
        success: false,
        message: "Invalid role. Role must be 'admin', 'manager', or 'member'",
      });
    }

    // Safety: prevent admin from demoting themselves directly to avoid lockout
    if (isSelfAccount(id, req.user?._id) && normalizedRole !== "admin") {
      return res.status(400).json({
        success: false,
        message: "You cannot demote your own admin account.",
      });
    }

    const user = await UserModel.findById(id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    user.role = normalizedRole;
    await user.save();

    await recordSystemAuditLog({
      actor: req.user,
      action: `updated role to ${normalizedRole}`,
      resource: user.name || user.email,
      category: "Security",
    });

    // Trigger role update notification email (non-blocking; skip real SMTP in test runs)
    const clientBaseUrl = config.CLIENT_URL;
    const isTestRun =
      process.env.NODE_ENV === "test" ||
      process.argv.some((a) => a.includes("test"));

    if (!isTestRun || typeof req.sendEmail === "function") {
      const dispatchEmail = req.sendEmail || sendEmail;
      await dispatchEmail({
        to: user.email,
        subject: `Your ${BRAND.PRODUCT_NAME} role has been updated to ${normalizedRole.toUpperCase()}`,
        html: roleUpdatedTemplate({
          name: user.name,
          role: normalizedRole,
          clientBaseUrl,
        }),
      }).catch((err) =>
        console.error("Role update email delivery error:", err.message)
      );
    }

    res.status(200).json({
      success: true,
      message: `User role successfully updated to '${user.role}'`,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("updateUserRole error:", error.message);
    res.status(500).json({
      success: false,
      message: "Server error updating user role",
    });
  }
};

/**
 * @desc    Update a user's details (profile credentials, role permissions, department, responsibility, etc.)
 * @route   PATCH /api/admin/users/:id
 * @access  Private / Admin
 */
export const updateUserDetails = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      name,
      username,
      email,
      role,
      department,
      responsibility,
      jobTitle,
      phone,
      location,
      permissions,
      approvalStatus,
    } = req.body;

    const user = await UserModel.findById(id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    if (isManagerRequester(req)) {
      if (user.role !== "member") {
        return res.status(403).json({
          success: false,
          message: "Managers can only edit employee accounts.",
        });
      }
      if (role !== undefined && role !== null && role !== "") {
        const normalizedRequestedRole = String(role).toLowerCase().trim();
        if (normalizedRequestedRole !== user.role) {
          return res.status(403).json({
            success: false,
            message: "Managers are not authorized to modify system roles or promote users.",
          });
        }
      }
      if (permissions !== undefined || approvalStatus !== undefined) {
        return res.status(403).json({
          success: false,
          message: "Managers are not authorized to modify system permissions or approval states.",
        });
      }
    }

    const changes = [];

    // Role check & demotion safety
    if (role !== undefined && role !== null && role !== "") {
      const normalizedRole = role.toLowerCase().trim();

      if (!VALID_ADMIN_ROLES.includes(normalizedRole)) {
        return res.status(400).json({
          success: false,
          message: "Invalid role. Role must be 'admin', 'manager', or 'member'",
        });
      }

      if (isSelfAccount(id, req.user?._id) && normalizedRole !== "admin") {
        return res.status(400).json({
          success: false,
          message: "You cannot demote your own admin account.",
        });
      }

      if (user.role !== normalizedRole) {
        changes.push({
          label: "System Role",
          oldValue: user.role.toUpperCase(),
          newValue: normalizedRole.toUpperCase(),
        });
        user.role = normalizedRole;
      }
    }

    // Name
    if (name !== undefined && name.trim() && user.name !== name.trim()) {
      changes.push({
        label: "Full Name",
        oldValue: user.name || "None",
        newValue: name.trim(),
      });
      user.name = name.trim();
    }

    // Username
    if (username !== undefined && (user.username || "") !== username.trim()) {
      const trimmedUsername = username.trim();
      if (trimmedUsername) {
        const existingUsername = await UserModel.findOne({
          username: trimmedUsername,
          _id: { $ne: user._id },
        });
        if (existingUsername) {
          return res.status(400).json({
            success: false,
            message: "Username is already taken by another account",
          });
        }
      }
      changes.push({
        label: "Username",
        oldValue: user.username || "None",
        newValue: trimmedUsername || "None",
      });
      user.username = trimmedUsername || undefined;
    }

    // Email
    let emailChanged = false;
    const oldEmail = user.email;
    if (email !== undefined && email.trim() && user.email !== email.toLowerCase().trim()) {
      const cleanEmail = email.toLowerCase().trim();
      const existingEmail = await UserModel.findOne({
        email: cleanEmail,
        _id: { $ne: user._id },
      });
      if (existingEmail) {
        return res.status(400).json({
          success: false,
          message: "Email is already registered to another account",
        });
      }
      changes.push({
        label: "Email Address",
        oldValue: user.email,
        newValue: cleanEmail,
      });
      user.email = cleanEmail;
      emailChanged = true;
    }

    // Department
    if (department !== undefined && (user.department || "") !== department.trim()) {
      changes.push({
        label: "Department",
        oldValue: user.department || "None",
        newValue: department.trim() || "None",
      });
      user.department = department.trim();
    }

    // Team & Responsibility
    if (responsibility !== undefined && (user.responsibility || "") !== responsibility.trim()) {
      changes.push({
        label: "Team & Responsibility",
        oldValue: user.responsibility || "None",
        newValue: responsibility.trim() || "None",
      });
      user.responsibility = responsibility.trim();
    }

    // Job Title / Discipline
    if (jobTitle !== undefined && (user.jobTitle || "") !== jobTitle.trim()) {
      changes.push({
        label: "Job Title",
        oldValue: user.jobTitle || "None",
        newValue: jobTitle.trim() || "None",
      });
      user.jobTitle = jobTitle.trim();
    }

    // Phone
    if (phone !== undefined && (user.phone || "") !== phone.trim()) {
      changes.push({
        label: "Phone Number",
        oldValue: user.phone || "None",
        newValue: phone.trim() || "None",
      });
      user.phone = phone.trim();
    }

    // Location
    if (location !== undefined && (user.location || "") !== location.trim()) {
      changes.push({
        label: "Location",
        oldValue: user.location || "None",
        newValue: location.trim() || "None",
      });
      user.location = location.trim();
    }

    await user.save();

    // Synchronize linked invitation if exists
    try {
      await Invitation.updateMany(
        {
          $or: [{ userId: user._id }, { email: oldEmail }],
        },
        {
          $set: {
            name: user.name,
            email: user.email,
            role: user.role,
            department: user.department,
            jobProfile: user.responsibility,
            jobTitle: user.jobTitle,
          },
        }
      );
    } catch (invErr) {
      console.error("Error updating linked invitation:", invErr.message);
    }

    // If changes were made, trigger notification email concurrently
    if (changes.length > 0) {
      await recordSystemAuditLog({
        actor: req.user,
        action: "updated user profile & credentials",
        resource: user.name || user.email,
        category: "Users",
        details: changes.map((c) => `${c.label}: ${c.newValue}`).join(", "),
      });
      const clientBaseUrl = config.CLIENT_URL;
      const emailSubject = `Your ${BRAND.PRODUCT_NAME} account details have been updated`;
      const emailHtml = accountDetailsUpdatedTemplate({
        name: user.name,
        changes,
        clientBaseUrl,
      });

      const recipientEmails = emailChanged ? [user.email, oldEmail] : [user.email];
      await Promise.allSettled(
        recipientEmails.map((recipient) =>
          sendEmail({
            to: recipient,
            subject: emailSubject,
            html: emailHtml,
          }).catch((err) =>
            console.error(`User update email delivery error to ${recipient}:`, err.message)
          )
        )
      );
    }

    res.status(200).json({
      success: true,
      message: "User details updated successfully",
      changesCount: changes.length,
      user: {
        id: user._id,
        _id: user._id,
        name: user.name,
        username: user.username,
        email: user.email,
        role: user.role,
        department: user.department,
        responsibility: user.responsibility,
        jobTitle: user.jobTitle,
        phone: user.phone,
        location: user.location,
        status: user.status,
        isActive: user.isActive,
      },
    });
  } catch (error) {
    console.error("updateUserDetails error:", error.message);
    res.status(500).json({
      success: false,
      message: "Server error updating user details",
    });
  }
};

/**
 * @desc    Activate or Deactivate a user
 * @route   PATCH /api/admin/users/:id/status
 * @access  Private / Admin
 */
export const toggleUserStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { isActive } = req.body;

    if (isSelfAccount(id, req.user?._id)) {
      return res.status(isManagerRequester(req) ? 403 : 400).json({
        success: false,
        message: "You cannot deactivate your own account.",
      });
    }

    const user = await UserModel.findById(id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    if (isManagerRequester(req) && user.role !== "member") {
      return res.status(403).json({
        success: false,
        message: "Managers can only activate or deactivate employee accounts.",
      });
    }

    // If explicit isActive boolean provided, use it; otherwise toggle current status
    user.isActive = typeof isActive === "boolean" ? isActive : !user.isActive;
    if (user.isActive) {
      user.approvalStatus = "approved";
    }
    await user.save();

    await recordSystemAuditLog({
      actor: req.user,
      action: user.isActive ? "activated user account" : "deactivated user account",
      resource: user.name || user.email,
      category: "Users",
    });

    // If account was activated, update any pending invitation and notify the user
    const clientBaseUrl = config.CLIENT_URL;
    const loginUrl = `${clientBaseUrl}/login`;

    if (user.isActive) {
      try {
        await Invitation.updateMany(
          {
            $or: [{ userId: user._id }, { email: user.email }],
            status: "pending",
          },
          { $set: { status: "accepted", acceptedAt: new Date() } }
        );

        await sendEmail({
          to: user.email,
          subject: `Your ${BRAND.PRODUCT_NAME} account has been approved and activated!`,
          html: accountApprovedTemplate({
            name: user.name,
            loginUrl,
            context: "account",
          }),
        }).catch((err) => console.error("Activation email delivery error:", err.message));
      } catch (invErr) {
        console.error("Error updating invitation on user activation:", invErr.message);
      }
    } else {
      // Account deactivated - trigger deactivation notification email
      try {
        await sendEmail({
          to: user.email,
          subject: `Your ${BRAND.PRODUCT_NAME} account has been deactivated`,
          html: accountDeactivatedTemplate({
            name: user.name,
            clientBaseUrl,
          }),
        }).catch((err) => console.error("Deactivation email delivery error:", err.message));
      } catch (deactErr) {
        console.error("Error sending deactivation email:", deactErr.message);
      }
    }

    res.status(200).json({
      success: true,
      message: `User account is now ${user.isActive ? "Active" : "Deactivated"}`,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        isActive: user.isActive,
      },
    });
  } catch (error) {
    console.error("toggleUserStatus error:", error.message);
    res.status(500).json({
      success: false,
      message: "Server error changing user status",
    });
  }
};

/**
 * @desc    Delete a user
 * @route   DELETE /api/admin/users/:id
 * @access  Private / Admin
 */
export const deleteUser = async (req, res) => {
  try {
    if (!isAdminRequester(req)) {
      return res.status(403).json({
        success: false,
        message: "Managers are not authorized to delete employees.",
      });
    }

    const { id } = req.params;

    if (isSelfAccount(id, req.user?._id)) {
      return res.status(400).json({
        success: false,
        message: "You cannot delete your own admin account.",
      });
    }

    const user = await UserModel.findByIdAndDelete(id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    if (user.avatarFileId) {
      safeCleanupFile(user.avatarFileId).catch(() => {});
    }

    // Cascade-remove deleted user references from projects and tasks to prevent orphaned entries
    await Promise.all([
      ProjectModel.updateMany(
        { "members.user": user._id },
        { $pull: { members: { user: user._id } } }
      ).catch(() => null),
      TaskModel.updateMany(
        { assignees: user._id },
        { $pull: { assignees: user._id } }
      ).catch(() => null),
    ]);

    await recordSystemAuditLog({
      actor: req.user,
      action: "removed user account",
      resource: user.name || user.email,
      category: "Users",
    });

    // Revoke associated invitation when user is deleted from user db
    try {
      const cleanEmail = (user.email || "").toLowerCase().trim();
      const filter = {
        $or: [{ userId: user._id }, { email: cleanEmail }],
        status: { $ne: "revoked" },
      };

      if (mongoose.connection?.readyState === 1) {
        await Invitation.updateMany(filter, { $set: { status: "revoked" } });
      } else if (typeof Invitation.updateMany === "function") {
        await Promise.race([
          Invitation.updateMany(filter, { $set: { status: "revoked" } }),
          new Promise((_, reject) => setTimeout(() => reject(new Error("Timeout")), 200)),
        ]).catch(() => null);
      }

      // Trigger revocation notification email
      const clientBaseUrl = config.CLIENT_URL;

      await sendEmail({
        to: user.email,
        subject: `Your ${BRAND.PRODUCT_NAME} invitation has been revoked`,
        html: accountRevokedTemplate({
          name: user.name,
          clientBaseUrl,
          context: "user_deleted",
        }),
      }).catch((err) =>
        console.error("Revoke on delete email delivery error:", err.message)
      );
    } catch (invErr) {
      console.error("Error revoking invitation on user deletion:", invErr.message);
    }

    res.status(200).json({
      success: true,
      message: `User '${user.name}' has been successfully deleted.`,
    });
  } catch (error) {
    console.error("deleteUser error:", error.message);
    res.status(500).json({
      success: false,
      message: "Server error deleting user",
    });
  }
};

/**
 * @desc    Admin: Create a new user account directly
 * @route   POST /api/admin/users
 * @access  Private / Admin
 */
export const createAdminUser = async (req, res) => {
  try {
    if (!isAdminRequester(req)) {
      return res.status(403).json({
        success: false,
        message: "Managers are not authorized to create user accounts.",
      });
    }

    const {
      name,
      email,
      password,
      role,
      jobTitle,
      username,
      phone,
      phoneNumber,
      location,
      department,
      responsibility,
    } = req.body;

    if (!name || !email) {
      return res.status(400).json({
        success: false,
        message: "Name and email are required.",
      });
    }

    const cleanEmail = email.toLowerCase().trim();
    const existing = await UserModel.findOne({ email: cleanEmail });
    if (existing && existing.isActive) {
      return res.status(409).json({
        success: false,
        message: "A user with this email already exists.",
      });
    }

    const validRoles = ["admin", "manager", "member"];
    let assignedRole = "member";
    if (role) {
      const normalized = role.toLowerCase().trim();
      if (validRoles.includes(normalized)) {
        assignedRole = normalized;
      }
    }

    const userPhone = phone || phoneNumber || "";

    // Delegate invitation creation and email delivery to invitation.service
    const { invitation, user: newUser, temporaryPassword } = await createInvitation({
      adminUser: req.user || { _id: new mongoose.Types.ObjectId() },
      name,
      email: cleanEmail,
      role: assignedRole,
      jobTitle,
      department,
      responsibility,
      phone: userPhone,
      location,
      password,
      username,
    });

    await recordSystemAuditLog({
      actor: req.user,
      action: "created a new user account",
      resource: newUser.name || newUser.email,
      category: "Users",
    });

    return res.status(201).json({
      success: true,
      message: "User created successfully",
      user: {
        id: newUser._id,
        _id: newUser._id,
        name: newUser.name,
        email: newUser.email,
        username: newUser.username,
        role: newUser.role,
        jobTitle: newUser.jobTitle,
        department: newUser.department,
        responsibility: newUser.responsibility,
        isActive: newUser.isActive,
        createdAt: newUser.createdAt,
        ...(temporaryPassword && { temporaryPassword }),
      },
      ...(invitation && { invitationId: invitation._id }),
    });
  } catch (error) {
    console.error("createAdminUser error:", error.message);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Server error creating user",
      ...(error.invitation && { invitationId: error.invitation._id }),
    });
  }
};

/**
 * @desc    Get Manager Dashboard overview payload (scoped by monitoring permissions)
 * @route   GET /api/admin/manager-dashboard
 * @access  Private / Admin or Manager
 */
export const getManagerDashboardStats = async (req, res) => {
  try {
    if (!isAdminRequester(req) && !isManagerRequester(req)) {
      return res.status(403).json({
        success: false,
        message: "Access denied. Admin or Manager role required.",
      });
    }

    const dashboard = await buildManagerDashboardData(req.user);
    return res.status(200).json({
      success: true,
      dashboard,
      stats: dashboard.summary,
    });
  } catch (error) {
    console.error("getManagerDashboardStats error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error fetching manager dashboard metrics",
    });
  }
};

/**
 * @desc    Get an employee's permitted projects and tasks
 * @route   GET /api/admin/users/:id/work
 * @access  Private / Admin or Manager
 */
export const getUserWorkOverview = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID format",
      });
    }

    const targetUser = await UserModel.findById(id).select(
      "-password -refreshToken -resetPasswordToken -resetPasswordExpires"
    );
    if (!targetUser) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    if (isManagerRequester(req) && targetUser.role === "admin") {
      return res.status(403).json({
        success: false,
        message: "Managers cannot inspect administrator accounts.",
      });
    }

    const work = await getScopedEmployeeWorkOverview(id, req.user);
    return res.status(200).json({
      success: true,
      user: targetUser,
      ...work,
    });
  } catch (error) {
    console.error("getUserWorkOverview error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error fetching employee work overview",
    });
  }
};

/**
 * @desc    Get read-only Task Activity Logs (scoped to permitted projects/tasks)
 * @route   GET /api/admin/task-logs
 * @access  Private / Admin or Manager
 */
export const getTaskLogs = async (req, res) => {
  try {
    if (!isAdminRequester(req) && !isManagerRequester(req)) {
      return res.status(403).json({
        success: false,
        message: "Access denied. Admin or Manager role required.",
      });
    }

    const result = await getScopedTaskLogs(req.user, req.query || {});
    if (result.forbiddenProject) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to view task logs for this project.",
      });
    }

    return res.status(200).json({
      success: true,
      count: result.logs.length,
      logs: result.logs,
      data: result.logs,
      pagination: {
        page: result.page,
        limit: result.limit,
        total: result.total,
        totalPages: result.totalPages,
      },
    });
  } catch (error) {
    console.error("getTaskLogs error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error fetching task activity logs",
    });
  }
};

/**
 * @desc    Get Overdue Tasks with daysOverdue, filters, and pagination (scoped)
 * @route   GET /api/admin/overdue-tasks
 * @access  Private / Admin or Manager
 */
export const getOverdueTasks = async (req, res) => {
  try {
    if (!isAdminRequester(req) && !isManagerRequester(req)) {
      return res.status(403).json({
        success: false,
        message: "Access denied. Admin or Manager role required.",
      });
    }

    const result = await getScopedOverdueTasks(req.user, req.query || {});
    if (result.forbiddenProject) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to view overdue tasks for this project.",
      });
    }

    return res.status(200).json({
      success: true,
      count: result.tasks.length,
      totalOverdue: result.total,
      tasks: result.tasks,
      data: result.tasks,
      pagination: {
        page: result.page,
        limit: result.limit,
        total: result.total,
        totalPages: result.totalPages,
      },
    });
  } catch (error) {
    console.error("getOverdueTasks error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error fetching overdue tasks",
    });
  }
};

/**
 * @desc    Get System Audit Logs (Admin only)
 * @route   GET /api/admin/audit-logs
 * @access  Private / Admin
 */
export const getAuditLogs = async (req, res) => {
  try {
    if (!isAdminRequester(req)) {
      return res.status(403).json({
        success: false,
        message: "Only administrators can access system audit logs.",
      });
    }

    const result = await getAdminSystemActivityLogs(req.query || {});

    return res.status(200).json({
      success: true,
      count: result.logs.length,
      logs: result.logs,
      pagination: {
        page: result.page,
        limit: result.limit,
        total: result.total,
        totalPages: result.totalPages,
      },
    });
  } catch (error) {
    console.error("getAuditLogs error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error fetching system audit logs",
    });
  }
};

/**
 * @desc    Get full Administrative Monitoring Overview (Admin: org-wide; Manager: permitted scope)
 * @route   GET /api/admin/overview
 * @access  Private / Admin or Manager
 */
export const getAdminOverview = async (req, res) => {
  try {
    if (!isAdminRequester(req) && !isManagerRequester(req)) {
      return res.status(403).json({
        success: false,
        message: "Access denied. Admin or Manager role required.",
      });
    }

    const dashboard = isManagerRequester(req)
      ? await buildManagerDashboardData(req.user)
      : await buildAdminOrganizationDashboard(req.user);

    return res.status(200).json({
      success: true,
      dashboard,
      stats: dashboard.summary,
    });
  } catch (error) {
    console.error("getAdminOverview error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error fetching administrative overview",
    });
  }
};

/**
 * @desc    Get Projects for Administrative Monitoring (Admin: all; Manager: permitted scope)
 * @route   GET /api/admin/projects
 * @access  Private / Admin or Manager
 */
export const getAdminProjects = async (req, res) => {
  try {
    if (!isAdminRequester(req) && !isManagerRequester(req)) {
      return res.status(403).json({
        success: false,
        message: "Access denied. Admin or Manager role required.",
      });
    }

    const result = await getScopedAdminProjects(req.user, req.query || {});
    return res.status(200).json({
      success: true,
      count: result.projects.length,
      projects: result.projects,
      data: result.projects,
      pagination: {
        page: result.page,
        limit: result.limit,
        total: result.total,
        totalPages: result.totalPages,
      },
    });
  } catch (error) {
    console.error("getAdminProjects error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error fetching administrative projects",
    });
  }
};

/**
 * @desc    Get Tasks for Administrative Monitoring (Admin: all; Manager: permitted scope)
 * @route   GET /api/admin/tasks
 * @access  Private / Admin or Manager
 */
export const getAdminTasks = async (req, res) => {
  try {
    if (!isAdminRequester(req) && !isManagerRequester(req)) {
      return res.status(403).json({
        success: false,
        message: "Access denied. Admin or Manager role required.",
      });
    }

    const result = await getScopedAdminTasks(req.user, req.query || {});
    return res.status(200).json({
      success: true,
      count: result.tasks.length,
      tasks: result.tasks,
      data: result.tasks,
      pagination: {
        page: result.page,
        limit: result.limit,
        total: result.total,
        totalPages: result.totalPages,
      },
    });
  } catch (error) {
    console.error("getAdminTasks error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error fetching administrative tasks",
    });
  }
};

/**
 * @desc    Get System Role Permissions Matrix (Admin only)
 * @route   GET /api/admin/permissions
 * @access  Private / Admin
 */
export const getPermissionsMatrix = async (req, res) => {
  try {
    if (!isAdminRequester(req)) {
      return res.status(403).json({
        success: false,
        message: "Only administrators can inspect system permissions.",
      });
    }

    const permissions = await getRolePermissionsMatrix();
    return res.status(200).json({
      success: true,
      permissions,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Server error fetching role permissions",
    });
  }
};

/**
 * @desc    Update System Role Permissions Matrix (Admin only)
 * @route   PATCH /api/admin/permissions
 * @access  Private / Admin
 */
export const updatePermissionsMatrix = async (req, res) => {
  try {
    if (!isAdminRequester(req)) {
      return res.status(403).json({
        success: false,
        message: "Only administrators can modify system permissions.",
      });
    }

    const { role, permissionKey, value } = req.body || {};
    const permissions = await updateRolePermissionMatrix(
      role,
      permissionKey,
      value,
      req.user
    );

    return res.status(200).json({
      success: true,
      message: `Permission '${permissionKey}' updated for ${role}`,
      permissions,
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Server error updating role permissions",
    });
  }
};

/**
 * @desc    Get Organization & System Settings
 * @route   GET /api/admin/settings
 * @access  Private / Admin or Manager
 */
export const getOrganizationSettings = async (req, res) => {
  try {
    if (!isAdminRequester(req) && !isManagerRequester(req)) {
      return res.status(403).json({
        success: false,
        message: "Access denied. Admin or Manager role required.",
      });
    }

    const settings = await getOrganizationSettingsData();
    return res.status(200).json({
      success: true,
      settings,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Server error fetching organization settings",
    });
  }
};

/**
 * @desc    Update Organization & System Settings (Admin only)
 * @route   PATCH /api/admin/settings
 * @access  Private / Admin
 */
export const updateOrganizationSettings = async (req, res) => {
  try {
    if (!isAdminRequester(req)) {
      return res.status(403).json({
        success: false,
        message: "Only administrators can modify organization settings.",
      });
    }

    const settings = await updateOrganizationSettingsData(req.user, req.body || {});
    return res.status(200).json({
      success: true,
      message: "Organization settings updated successfully.",
      settings,
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Server error updating organization settings",
    });
  }
};

/**
 * @desc    Export Full Workspace Archive Snapshot JSON (Admin only)
 * @route   GET /api/admin/export
 * @access  Private / Admin
 */
export const exportWorkspaceArchive = async (req, res) => {
  try {
    if (!isAdminRequester(req)) {
      return res.status(403).json({
        success: false,
        message: "Only administrators can export workspace data.",
      });
    }

    const snapshot = await buildWorkspaceArchiveExport();
    await recordSystemAuditLog({
      actor: req.user,
      action: "exported full workspace archive",
      resource: snapshot.settings?.orgName || "Workspace",
      category: "Security",
    });

    return res.status(200).json({
      success: true,
      snapshot,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Server error exporting workspace snapshot",
    });
  }
};

/**
 * @desc    Update task fields (status, priority, schedule, details) from Admin/Manager Console
 * @route   PATCH /api/admin/tasks/:taskId
 * @access  Private / Admin or Manager
 */
export const updateAdminPanelTask = async (req, res) => {
  try {
    if (!isAdminRequester(req) && !isManagerRequester(req)) {
      return res.status(403).json({
        success: false,
        message: "Access denied. Admin or Manager role required.",
      });
    }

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

    const previousStatus = task.status;
    const previousPriority = task.priority;

    if (req.body.title !== undefined) {
      if (typeof req.body.title !== "string" || req.body.title.trim().length < 3) {
        return res.status(400).json({
          success: false,
          message: "Task title must be at least 3 characters.",
        });
      }
      task.title = req.body.title.trim();
    }

    const editableFields = [
      "description",
      "status",
      "priority",
      "startDate",
      "dueDate",
      "estimatedTime",
      "tags",
    ];
    editableFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        task[field] = req.body[field];
      }
    });

    if (task.startDate && task.dueDate) {
      const s = new Date(task.startDate);
      const d = new Date(task.dueDate);
      if (!Number.isNaN(s.getTime()) && !Number.isNaN(d.getTime()) && d < s) {
        return res.status(400).json({
          success: false,
          message: "Due date cannot be before start date.",
        });
      }
    }

    await task.save();

    const populated = await TaskModel.findById(task._id)
      .populate("project", "name key color status manager owner members")
      .populate("creator", "name email avatar username jobTitle")
      .populate("assignees", "name email avatar username jobTitle role");

    const projectDoc =
      populated?.project && typeof populated.project === "object"
        ? populated.project
        : task.project
        ? await ProjectModel.findById(task.project).select("name")
        : null;

    const changeParts = [];
    let action = "TASK_UPDATED";
    if (req.body.status !== undefined && task.status !== previousStatus) {
      action = "TASK_STATUS_CHANGED";
      changeParts.push(`Status: ${previousStatus} -> ${task.status}`);
    }
    if (req.body.priority !== undefined && task.priority !== previousPriority) {
      if (action === "TASK_UPDATED") action = "TASK_PRIORITY_CHANGED";
      changeParts.push(`Priority: ${previousPriority} -> ${task.priority}`);
    }

    await recordTaskActivityLog({
      action,
      task: populated || task,
      project: projectDoc,
      previousStatus,
      newStatus: task.status,
      previousPriority,
      newPriority: task.priority,
      details: changeParts.join(" • ") || "Task updated from console",
      user: req.user,
    });

    return res.status(200).json({
      success: true,
      message: "Task updated successfully",
      task: populated || task,
      data: populated || task,
    });
  } catch (error) {
    console.error("updateAdminPanelTask error:", error.message);
    return res.status(500).json({
      success: false,
      message: error.message || "Server error updating task",
    });
  }
};



