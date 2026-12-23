import mongoose from "mongoose";
import UserModel from "../models/user.model.js";
import ChannelMemberModel from "../models/channelMember.model.js";
import ChannelModel from "../models/channel.model.js";
import { escapeRegex } from "../utils/regex.util.js";
import { parsePagination } from "../utils/controller.util.js";
import {
  uploadImage,
  safeCleanupFile,
  MEDIA_FOLDERS,
} from "../services/imagekit.service.js";
import {
  getPersonalDashboardSummary,
  searchScopedWorkspace,
} from "../services/personalWorkspace.service.js";
import {
  generateAccessAndRefreshTokens,
  getRefreshTokenCookieOptions,
} from "../utils/generateToken.js";
import { hashRefreshToken } from "../services/auth.service.js";
import { formatAuthResponse } from "../utils/authResponse.util.js";
import { getPasswordStrengthError } from "../utils/passwordPolicy.util.js";

const deriveStatus = (u) => {
  if (!u?.isActive) return "inactive";
  if (u.approvalStatus === "pending") return "pending";
  if (u.approvalStatus === "revoked") return "revoked";
  return "active";
};

/**
 * @desc    Get current user profile
 * @route   GET /api/users/profile
 * @access  Private
 */
export const getUserProfile = async (req, res) => {
  try {
    const rawUser = await UserModel.findById(req.user._id)
      .select(
        "-password -refreshToken -resetPasswordToken -resetPasswordExpires -tokenVersion -__v"
      )
      .lean();

    if (!rawUser) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    const isGoogleCalendarConnected = Boolean(rawUser.googleRefreshToken);
    delete rawUser.googleRefreshToken;

    const user = {
      ...rawUser,
      id: rawUser.id || rawUser._id,
      status: rawUser.status || deriveStatus(rawUser),
      isGoogleCalendarConnected,
    };

    res.status(200).json({
      success: true,
      user,
    });
  } catch (error) {
    console.error("getUserProfile error:", error.message);
    res.status(500).json({
      success: false,
      message: "Server error fetching user profile",
    });
  }
};

/**
 * @desc    Update current user profile (Supports both JSON & multipart image upload)
 * @route   PUT /api/users/profile
 * @access  Private
 */
export const updateUserProfile = async (req, res) => {
  let uploadedMedia = null;

  try {
    const user = await UserModel.findById(req.user._id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    const {
      name,
      username,
      phone,
      bio,
      jobTitle,
      jobDescription,
      department,
      responsibility,
      location,
      timezone,
      avatar,
      twoFactorEnabled,
      notificationPreferences,
    } = req.body || {};

    if (typeof name === "string" && name.trim()) user.name = name.trim();
    if (typeof username === "string") {
      const cleanUsername = username.trim().toLowerCase();
      if (cleanUsername && cleanUsername !== user.username) {
        const existingUsername = await UserModel.findOne({
          username: cleanUsername,
          _id: { $ne: user._id },
        });
        if (existingUsername) {
          return res.status(409).json({
            success: false,
            message: "Username is already taken by another team member",
          });
        }
        user.username = cleanUsername;
      }
    }
    if (typeof phone === "string") user.phone = phone.trim();
    if (typeof bio === "string") user.bio = bio.trim();
    if (typeof jobTitle === "string") user.jobTitle = jobTitle.trim();
    if (typeof jobDescription === "string") user.jobDescription = jobDescription.trim();
    if (typeof department === "string") user.department = department.trim();
    if (typeof responsibility === "string") user.responsibility = responsibility.trim();
    if (typeof location === "string") user.location = location.trim();
    if (typeof timezone === "string") user.timezone = timezone.trim();
    if (twoFactorEnabled !== undefined) {
      user.twoFactorEnabled =
        typeof twoFactorEnabled === "string"
          ? twoFactorEnabled === "true"
          : Boolean(twoFactorEnabled);
    }
    if (notificationPreferences !== undefined) {
      let prefs = null;
      if (typeof notificationPreferences === "string") {
        try {
          prefs = JSON.parse(notificationPreferences);
        } catch {
          return res.status(400).json({
            success: false,
            message: "Invalid notificationPreferences JSON format",
          });
        }
      } else if (
        notificationPreferences !== null &&
        typeof notificationPreferences === "object" &&
        !Array.isArray(notificationPreferences)
      ) {
        prefs = notificationPreferences;
      } else {
        return res.status(400).json({
          success: false,
          message: "notificationPreferences must be a valid object",
        });
      }

      if (!prefs || typeof prefs !== "object" || Array.isArray(prefs)) {
        return res.status(400).json({
          success: false,
          message: "notificationPreferences must be a valid object",
        });
      }

      user.notificationPreferences = {
        assignedTasks:
          prefs.assignedTasks !== undefined
            ? Boolean(prefs.assignedTasks)
            : user.notificationPreferences?.assignedTasks ?? true,
        weeklyDigest:
          prefs.weeklyDigest !== undefined
            ? Boolean(prefs.weeklyDigest)
            : user.notificationPreferences?.weeklyDigest ?? true,
        directMessages:
          prefs.directMessages !== undefined
            ? Boolean(prefs.directMessages)
            : user.notificationPreferences?.directMessages ?? true,
        projectMilestones:
          prefs.projectMilestones !== undefined
            ? Boolean(prefs.projectMilestones)
            : user.notificationPreferences?.projectMilestones ?? false,
      };
    }

    const oldFileId = user.avatarFileId;

    // Handle image file if uploaded in multipart/form-data
    if (req.file) {
      uploadedMedia = await uploadImage({
        buffer: req.file.buffer,
        originalName: req.file.originalname,
        mimeType: req.file.verifiedMimeType || req.file.mimetype,
        folder: MEDIA_FOLDERS.PROFILES,
        tags: ["avatar", "user", user._id.toString()],
      });

      user.avatar = uploadedMedia.url;
      user.avatarFileId = uploadedMedia.fileId;
    } else if (typeof avatar === "string") {
      user.avatar = avatar;
    }

    const updatedUser = await user.save();

    // Clean up replaced old file if a new file was uploaded
    if (uploadedMedia?.fileId && oldFileId && oldFileId !== uploadedMedia.fileId) {
      safeCleanupFile(oldFileId);
    }

    res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      user: {
        id: updatedUser._id,
        name: updatedUser.name,
        username: updatedUser.username,
        email: updatedUser.email,
        role: updatedUser.role,
        department: updatedUser.department,
        responsibility: updatedUser.responsibility,
        jobTitle: updatedUser.jobTitle,
        jobDescription: updatedUser.jobDescription,
        phone: updatedUser.phone,
        bio: updatedUser.bio,
        location: updatedUser.location,
        timezone: updatedUser.timezone,
        avatar: updatedUser.avatar,
        avatarFileId: updatedUser.avatarFileId,
        twoFactorEnabled: updatedUser.twoFactorEnabled,
        passwordChangedAt: updatedUser.passwordChangedAt || null,
        notificationPreferences: updatedUser.notificationPreferences,
        mutedConversations: Array.isArray(updatedUser.mutedConversations)
          ? updatedUser.mutedConversations
          : [],
      },
    });
  } catch (error) {
    if (uploadedMedia?.fileId) {
      await safeCleanupFile(uploadedMedia.fileId);
    }

    console.error("updateUserProfile error:", error.message);
    if (error?.name === "ValidationError") {
      const firstMsg =
        Object.values(error.errors || {})[0]?.message || "Invalid profile data";
      return res.status(400).json({
        success: false,
        message: firstMsg,
      });
    }
    if (error?.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Username or email is already in use",
      });
    }
    return res.status(500).json({
      success: false,
      message: "Server error updating user profile",
    });
  }
};


/**
 * @desc    Get all active users (for team directory & task assignees)
 * @route   GET /api/users
 * @access  Private
 */
export const getAllUsers = async (req, res) => {
  try {
    const { search } = req.query || {};
    const query = { isActive: true };

    if (typeof search === "string" && search.trim()) {
      const s = escapeRegex(search.trim());
      query.$or = [
        { name: { $regex: s, $options: "i" } },
        { email: { $regex: s, $options: "i" } },
        { username: { $regex: s, $options: "i" } },
      ];
    }

    // PERF-03: Paginate list query with sensible boundaries
    const { pageNum, limitNum, skip } = parsePagination(req.query);

    const [total, rawUsers] = await Promise.all([
      UserModel.countDocuments(query),
      UserModel.find(query)
        .select("name username email avatar jobTitle department responsibility")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum)
        .lean(),
    ]);

    const users = (rawUsers || []).map((u) => ({
      ...u,
      id: u.id || u._id,
    }));

    res.status(200).json({
      success: true,
      count: users.length,
      users,
      data: users,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  } catch (error) {
    console.error("getAllUsers error:", error.message);
    res.status(500).json({
      success: false,
      message: "Server error fetching users",
    });
  }
};

/**
 * @desc    Get single user by ID
 * @route   GET /api/users/:id
 * @access  Private
 */
export const getUserById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID format",
      });
    }

    const rawUser = await UserModel.findById(id)
      .select("name username email avatar jobTitle department responsibility")
      .lean();

    if (!rawUser) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    const user = {
      ...rawUser,
      id: rawUser.id || rawUser._id,
    };

    res.status(200).json({
      success: true,
      user,
    });
  } catch (error) {
    console.error("getUserById error:", error.message);
    res.status(500).json({
      success: false,
      message: "Server error fetching user",
    });
  }
};

/**
 * @desc    Change logged-in user password
 * @route   PUT /api/users/change-password
 * @access  Private
 */
export const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body ?? {};

    if (
      typeof currentPassword !== "string" ||
      !currentPassword ||
      typeof newPassword !== "string" ||
      !newPassword
    ) {
      return res.status(400).json({
        success: false,
        message: "Current password and new password are required",
      });
    }

    const passwordError = getPasswordStrengthError(newPassword);
    if (passwordError) {
      return res.status(400).json({
        success: false,
        message: passwordError,
      });
    }

    const user = await UserModel.findById(req.user._id).select(
      [
        "password",
        "tokenVersion",
        "refreshToken",
        "name",
        "username",
        "email",
        "role",
        "jobTitle",
        "jobDescription",
        "responsibility",
        "department",
        "avatar",
        "phone",
        "bio",
        "location",
        "timezone",
        "twoFactorEnabled",
        "isEmailVerified",
        "passwordChangedAt",
        "notificationPreferences",
        "mutedConversations",
        "lastActive",
        "createdAt",
      ].join(" ")
    );
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return res.status(400).json({
        success: false,
        message: "Current password does not match",
      });
    }

    user.password = newPassword;
    user.passwordChangedAt = new Date();
    user.tokenVersion = (user.tokenVersion || 0) + 1;

    // Issue fresh credentials for the new token version so the active session
    // survives the password change instead of being revoked on the next request.
    const { accessToken, refreshToken } = generateAccessAndRefreshTokens(
      user,
      user.role
    );
    user.refreshToken = hashRefreshToken(refreshToken);
    await user.save();

    res.cookie("refreshToken", refreshToken, getRefreshTokenCookieOptions(req));

    return res
      .status(200)
      .json(
        formatAuthResponse(
          user,
          accessToken,
          "Password changed successfully"
        )
      );
  } catch (error) {
    console.error("changePassword error:", error.message);
    res.status(500).json({
      success: false,
      message: "Server error changing password",
    });
  }
};

/**
 * @desc    Get personalized workspace dashboard summary for authenticated user
 * @route   GET /api/users/dashboard-summary
 * @access  Private
 */
export const getPersonalDashboardSummaryController = async (req, res) => {
  try {
    const dashboard = await getPersonalDashboardSummary(req.user);
    return res.status(200).json({
      success: true,
      ...dashboard,
    });
  } catch (error) {
    console.error("getPersonalDashboardSummaryController error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error fetching personal dashboard summary",
    });
  }
};

/**
 * @desc    Global scoped search across projects, tasks, and colleagues
 * @route   GET /api/users/search?q=...
 * @access  Private
 */
export const searchPersonalWorkspaceController = async (req, res) => {
  try {
    const { q = "", scope = "personal", channelId } = req.query || {};
    const safeQuery = typeof q === "string" ? q.trim() : "";

    // Channel member candidate search (returns max 10 safe fields, excludes existing channel members)
    if (channelId || scope === "channel") {
      const excludedIds = [new mongoose.Types.ObjectId(req.user._id)];
      if (channelId && mongoose.Types.ObjectId.isValid(String(channelId))) {
        const [members, channel] = await Promise.all([
          ChannelMemberModel.find({ channelId }).select("userId").lean(),
          ChannelModel.findById(channelId).select("members").lean(),
        ]);
        members.forEach((m) => {
          if (m?.userId) excludedIds.push(m.userId);
        });
        if (Array.isArray(channel?.members)) {
          channel.members.forEach((mid) => {
            if (mid) excludedIds.push(mid);
          });
        }
      }

      const filter = {
        _id: { $nin: excludedIds },
        isActive: { $ne: false },
      };

      // Scope to same organization/approval status if present
      if (req.user.organizationId) {
        filter.organizationId = req.user.organizationId;
      }

      if (safeQuery) {
        const escaped = escapeRegex(safeQuery);
        const prefixRegex = new RegExp(`^${escaped}`, "i");
        const containsRegex = new RegExp(escaped, "i");
        filter.$or = [
          { name: prefixRegex },
          { name: containsRegex },
          { email: prefixRegex },
          { email: containsRegex },
        ];
      }

      const users = await UserModel.find(filter)
        .select("name email avatar")
        .sort({ name: 1 })
        .limit(10)
        .lean();

      return res.status(200).json({
        success: true,
        users: users.map((u) => ({
          id: String(u._id),
          name: u.name || "",
          email: u.email || "",
          avatar: u.avatar || "",
        })),
      });
    }

    const normalizedScope = typeof scope === "string" ? scope : "personal";
    const safeScope =
      req.user.role === "admin" && normalizedScope === "admin"
        ? "admin"
        : normalizedScope === "accessible"
        ? "accessible"
        : "personal";

    const results = await searchScopedWorkspace(req.user, safeQuery, safeScope);
    return res.status(200).json({
      success: true,
      ...results,
    });
  } catch (error) {
    console.error("searchPersonalWorkspaceController error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error searching workspace",
    });
  }
};

