import jwt from "jsonwebtoken";
import UserModel from "../models/user.model.js";
import config from "../config/config.js";
import { isOriginAllowed } from "../utils/origin.util.js";

export const deriveUserStatus = (user) => {
  if (!user?.isActive) return "inactive";
  if (user.approvalStatus === "pending") return "pending";
  if (user.approvalStatus === "revoked") return "revoked";
  return "active";
};

/**
 * Middleware: Verify JWT Access Token (Authentication)
 * Checks Authorization header Bearer token and fallback cookies.accessToken
 */
export const protect = async (req, res, next) => {
  let token = null;

  // 1. Check Bearer token in Authorization header
  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith("Bearer ")
  ) {
    token = req.headers.authorization.split(" ")[1];
  } else if (req.cookies?.accessToken) {
    // 2. Fallback to HTTP-only cookie if available
    token = req.cookies.accessToken;
  }

  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Authentication required. Please provide a valid Bearer token.",
    });
  }

  try {
    const secret =
      config?.ACCESS_TOKEN_SECRET || process.env.ACCESS_TOKEN_SECRET;

    if (!secret) {
      throw new Error("JWT ACCESS_TOKEN_SECRET is not configured");
    }

    const decoded = jwt.verify(token, secret, { algorithms: ["HS256"] });
    const userId = decoded.userId || decoded.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Invalid token payload.",
      });
    }

    // Attach user to request (excluding password, refreshToken, googleRefreshToken, and reset tokens)
    const user = await UserModel.findById(userId)
      .select("-password -refreshToken -resetPasswordToken -resetPasswordExpires")
      .lean();

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "User session expired or user no longer exists.",
      });
    }

    const isGoogleCalendarConnected = Boolean(user.googleRefreshToken);
    delete user.googleRefreshToken;

    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        message: "Your account is deactivated. Please contact an administrator.",
      });
    }

    if (user.approvalStatus === "pending") {
      return res.status(403).json({
        success: false,
        code: "PENDING_APPROVAL",
        message:
          "Your account is pending administrator approval. Please wait for an administrator to approve your account.",
      });
    }

    if (user.approvalStatus === "revoked") {
      return res.status(403).json({
        success: false,
        code: "ACCOUNT_REVOKED",
        message:
          "Your account access has been revoked by an administrator.",
      });
    }

    // Token version revocation check (invalidates previous sessions on password change/reset)
    const tokenVersion = decoded.tokenVersion !== undefined ? decoded.tokenVersion : 0;
    const currentVersion = user.tokenVersion || 0;
    if (tokenVersion !== currentVersion) {
      return res.status(401).json({
        success: false,
        message: "Session invalidated due to password change. Please log in again.",
        code: "TOKEN_REVOKED",
      });
    }

    req.user = {
      ...user,
      id: user.id || user._id,
      status: user.status || deriveUserStatus(user),
      isGoogleCalendarConnected,
    };
    return next();
  } catch (error) {
    if (error.name === "TokenExpiredError") {
      return res.status(401).json({
        success: false,
        message: "Access token has expired. Please refresh your token.",
        code: "TOKEN_EXPIRED",
      });
    }

    return res.status(401).json({
      success: false,
      message: "Not authorized: Invalid access token.",
    });
  }
};

/**
 * Middleware: CSRF guard for cookie-authenticated auth endpoints.
 * Allows the request only when it is either a non-simple XHR (X-Requested-With)
 * or the Origin matches the request host / configured frontend origins.
 */
export const verifyCookieCsrf = (req, res, next) => {
  if (process.env.NODE_ENV === "test") {
    return next();
  }

  const requestedWith = String(req.headers["x-requested-with"] || "")
    .trim()
    .toLowerCase();
  if (requestedWith === "xmlhttprequest") {
    return next();
  }

  // Same-origin requests (no Origin header) are allowed; cross-origin requests
  // are validated against configured origins and the request host.
  if (isOriginAllowed(req.headers.origin, req)) {
    return next();
  }

  return res.status(403).json({
    success: false,
    message: "Forbidden: cross-site request blocked.",
  });
};

// Alias for protect
export const verifyToken = protect;

/**
 * Middleware: Authorize specific roles (Role-Based Access Control / RBAC)
 * @example authorizeRoles('admin')
 * @example authorizeRoles('admin', 'manager')
 */
export const authorizeRoles = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const normalizedAllowedRoles = roles.map((r) => r.toLowerCase().trim());
    const userRole = (req.user.role || "").toLowerCase().trim();

    if (!normalizedAllowedRoles.includes(userRole)) {
      return res.status(403).json({
        success: false,
        message: `Access denied: Role '${req.user.role}' is not authorized to access this resource. Required: [${roles.join(", ")}]`,
      });
    }

    next();
  };
};

// Alias for authorizeRoles
export const requireRole = authorizeRoles;

/**
 * Middleware: Require Admin Role
 */
export const requireAdmin = authorizeRoles("admin");

/**
 * Middleware: Require Manager or Admin Role
 */
export const requireManagerOrAdmin = authorizeRoles("admin", "manager");

export default {
  protect,
  verifyToken,
  verifyCookieCsrf,
  authorizeRoles,
  requireRole,
  requireAdmin,
  requireManagerOrAdmin,
};
