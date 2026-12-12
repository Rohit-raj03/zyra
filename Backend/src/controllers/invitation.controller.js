import mongoose from "mongoose";
import Invitation from "../models/invitation.model.js";
import invitationService from "../services/invitation.service.js";
import { recordSystemAuditLog } from "../services/adminMonitoring.service.js";
import { getRefreshTokenCookieOptions } from "../utils/generateToken.js";
import { formatAuthResponse as buildAuthResponse } from "../utils/authResponse.util.js";

const formatAuthResponse = (user, accessToken) =>
  buildAuthResponse(
    user,
    accessToken,
    "Account accepted and activated successfully"
  );

const isManagerUser = (req) => req?.user?.role === "manager";
const isAdminOrManager = (req) =>
  req?.user?.role === "admin" || isManagerUser(req);

const assertManagerMemberInvitationAccess = async (req, res, id) => {
  if (!isAdminOrManager(req)) {
    res.status(403).json({
      success: false,
      message: "Only administrators or managers can manage invitations.",
    });
    return false;
  }

  if (isManagerUser(req)) {
    if (!id || !mongoose.isValidObjectId(id)) {
      res.status(400).json({
        success: false,
        message: "Valid invitation ID is required",
      });
      return false;
    }
    const existing = await Invitation.findById(id);
    if (!existing) {
      res.status(404).json({
        success: false,
        message: "Invitation not found",
      });
      return false;
    }
    if (String(existing.role || "member").toLowerCase() !== "member") {
      res.status(403).json({
        success: false,
        message: "Managers can only manage invitations for Member accounts.",
      });
      return false;
    }
  }

  return true;
};

/**
 * @desc    Create and send employee invitation
 * @route   POST /api/invitations
 * @access  Private (Admin & Manager for member role)
 */
export const createInvitation = async (req, res) => {
  try {
    if (!isAdminOrManager(req)) {
      return res.status(403).json({
        success: false,
        message: "Only administrators or managers can create and send employee invitations.",
      });
    }

    const { name, email, role, jobTitle, department, jobProfile, phoneNumber, location } =
      req.body || {};

    const requestedRole = String(role || "member").toLowerCase().trim();
    if (isManagerUser(req) && requestedRole !== "member") {
      return res.status(403).json({
        success: false,
        message: "Managers can only invite Member accounts.",
      });
    }

    const { invitation } = await invitationService.createInvitation({
      adminUser: req.user,
      name,
      email,
      role: isManagerUser(req) ? "member" : role,
      jobTitle,
      department,
      jobProfile,
      phoneNumber,
      location,
    });

    await recordSystemAuditLog({
      actor: req.user,
      action: `invited ${invitation.role} member`,
      resource: invitation.name || invitation.email,
      category: "Teams",
    });

    return res.status(201).json({
      success: true,
      message: `Invitation successfully sent to ${invitation.email}`,
      data: invitation,
    });
  } catch (error) {
    console.error("createInvitation error:", error.message);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Failed to create and dispatch invitation",
      ...(error.invitation && { data: error.invitation }),
    });
  }
};

/**
 * @desc    Get all invitations with filtering & pagination
 * @route   GET /api/invitations
 * @access  Private (Admin only)
 */
export const getInvitations = async (req, res) => {
  try {
    const { page, limit, status, search } = req.query || {};
    const result = await invitationService.getInvitations({
      page,
      limit,
      status,
      search,
      excludeAdminRoles: req.user?.role === "manager",
    });

    return res.status(200).json({
      success: true,
      count: result.invitations.length,
      total: result.total,
      page: result.page,
      totalPages: result.totalPages,
      data: result.invitations,
      invitations: result.invitations,
    });
  } catch (error) {
    console.error("getInvitations error:", error.message);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Failed to retrieve invitations",
    });
  }
};

/**
 * @desc    Resend invitation with a newly generated secure token
 * @route   POST /api/invitations/:id/resend
 * @access  Private (Admin only)
 */
export const resendInvitation = async (req, res) => {
  try {
    const { id } = req.params;
    if (!(await assertManagerMemberInvitationAccess(req, res, id))) {
      return;
    }

    const { invitation } = await invitationService.resendInvitation({
      id,
      adminUser: req.user,
    });

    return res.status(200).json({
      success: true,
      message: `Fresh invitation successfully resent to ${invitation.email}`,
      data: invitation,
    });
  } catch (error) {
    console.error("resendInvitation error:", error.message);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Failed to resend invitation",
      ...(error.invitation && { data: error.invitation }),
    });
  }
};

/**
 * @desc    Revoke an active invitation
 * @route   DELETE /api/invitations/:id
 * @access  Private (Admin only)
 */
export const revokeInvitation = async (req, res) => {
  try {
    const { id } = req.params;
    if (!(await assertManagerMemberInvitationAccess(req, res, id))) {
      return;
    }

    const invitation = await invitationService.revokeInvitation({ id });

    return res.status(200).json({
      success: true,
      message: "Invitation successfully revoked",
      data: invitation,
    });
  } catch (error) {
    console.error("revokeInvitation error:", error.message);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Failed to revoke invitation",
    });
  }
};

/**
 * @desc    Update invitation status (accepted, revoked, pending)
 * @route   PATCH /api/invitations/:id/status
 * @access  Private (Admin only)
 */
export const updateInvitationStatus = async (req, res) => {
  try {
    const { id } = req.params;
    if (!(await assertManagerMemberInvitationAccess(req, res, id))) {
      return;
    }

    const { status } = req.body;
    const invitation = await invitationService.updateInvitationStatus({
      id,
      status,
      adminUser: req.user,
    });

    return res.status(200).json({
      success: true,
      message: `Invitation status successfully updated to '${invitation.status}'`,
      data: invitation,
    });
  } catch (error) {
    console.error("updateInvitationStatus error:", error.message);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Failed to update invitation status",
    });
  }
};

/**
 * @desc    Verify invitation token before presenting acceptance form
 * @route   GET /api/invitations/verify/:token
 * @access  Public
 */
export const verifyInvitationToken = async (req, res) => {
  try {
    const { token } = req.params;
    const data = await invitationService.verifyInvitationToken(token);

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Failed to verify invitation token",
    });
  }
};

/**
 * @desc    Accept invitation, create new employee user account, and issue session
 * @route   POST /api/invitations/accept
 * @access  Public
 */
export const acceptInvitation = async (req, res) => {
  try {
    const { token, password, name, credential } = req.body || {};

    const { user, accessToken, refreshToken } =
      await invitationService.acceptInvitation({
        rawToken: token,
        password,
        name,
        credential,
      });

    // Establish refresh cookie matching existing auth architecture
    res.cookie("refreshToken", refreshToken, getRefreshTokenCookieOptions(req));

    return res
      .status(201)
      .json(formatAuthResponse(user, accessToken));
  } catch (error) {
    console.error("acceptInvitation error:", error.message);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Failed to accept invitation",
    });
  }
};

export default {
  createInvitation,
  getInvitations,
  resendInvitation,
  revokeInvitation,
  updateInvitationStatus,
  verifyInvitationToken,
  acceptInvitation,
};
