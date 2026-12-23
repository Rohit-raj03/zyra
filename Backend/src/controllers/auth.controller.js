import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import UserModel from "../models/user.model.js";
import config from "../config/config.js";
import {
  getRefreshTokenCookieOptions,
  getRefreshTokenClearCookieOptions,
  verifyAccessToken,
  verifyRefreshToken,
} from "../utils/generateToken.js";
import authService, { hashRefreshToken } from "../services/auth.service.js";
import {
  generateCalendarConnectUrl,
  exchangeCodeForTokens,
} from "../services/google-auth.service.js";
import { encryptToken } from "../utils/tokenCrypto.util.js";
import { sendEmail } from "../services/email/email.service.js";
import { forgotPasswordTemplate } from "../services/email/templates/password-reset.template.js";
import { formatAuthResponse } from "../utils/authResponse.util.js";
import { AppError, asyncHandler } from "../utils/appError.util.js";
import { BRAND } from "../constants/branding.js";
import { getPasswordStrengthError } from "../utils/passwordPolicy.util.js";

const RESET_SUCCESS_MESSAGE =
  "If that email exists in our system, we've sent a password reset link.";
const RESET_TOKEN_TTL_MS = 15 * 60 * 1000;
const RESET_EMAIL_COOLDOWN_MS = 60 * 1000;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const isEligibleForPasswordReset = (user) => {
  if (!user || !user.isActive) return false;
  if (user.approvalStatus !== "approved") return false;
  // Block Google-only accounts that have no local password
  if (user.googleId && !user.password) return false;
  return true;
};

const clearResetTokenIfMatches = async (userId, hashedToken) => {
  try {
    await UserModel.updateOne(
      { _id: userId, resetPasswordToken: hashedToken },
      { $unset: { resetPasswordToken: 1, resetPasswordExpires: 1 } }
    );
  } catch (cleanupErr) {
    console.error(
      "Failed to clear reset token after email failure:",
      cleanupErr.message
    );
  }
};

const deriveStatus = (u) => {
  if (!u?.isActive) return "inactive";
  if (u.approvalStatus === "pending") return "pending";
  if (u.approvalStatus === "revoked") return "revoked";
  return "active";
};

const clearAuthCookies = (req, res) => {
  const clearOpts = getRefreshTokenClearCookieOptions(req);
  res.clearCookie("accessToken", clearOpts);
  res.clearCookie("refreshToken", clearOpts);
};

/**
 * @desc    Register a new user
 * @route   POST /api/auth/register
 * @access  Public
 */
export const registerUser = asyncHandler(async (req, res) => {
  const { user, accessToken, refreshToken, message } = await authService.register(
    req.body || {}
  );

  if (user.approvalStatus === "pending" || !accessToken) {
    return res.status(201).json({
      success: true,
      message:
        message ||
        "Registration successful. Your account is pending administrator approval.",
      user: {
        id: user._id,
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        approvalStatus: user.approvalStatus,
      },
    });
  }

  res.cookie("refreshToken", refreshToken, getRefreshTokenCookieOptions(req));
  console.debug("[auth] registerUser: userId=%s, refreshTokenCookieSet=%s", user._id, Boolean(refreshToken));
  return res
    .status(201)
    .json(formatAuthResponse(user, accessToken));
});

/**
 * @desc    Login existing user
 * @route   POST /api/auth/login
 * @access  Public
 */
export const loginUser = asyncHandler(async (req, res) => {
  const { user, accessToken, refreshToken } = await authService.login(
    req.body || {}
  );

  res.cookie("refreshToken", refreshToken, getRefreshTokenCookieOptions(req));
  console.debug("[auth] loginUser: userId=%s, refreshTokenCookieSet=%s", user._id, Boolean(refreshToken));
  return res
    .status(200)
    .json(formatAuthResponse(user, accessToken));
});

/**
 * @desc    Authenticate with Google ID Token (OAuth 2.0)
 * @route   POST /api/auth/google
 * @access  Public
 */
export const googleAuthUser = asyncHandler(async (req, res) => {
  const credential = req.body?.credential || req.body?.idToken || req.body?.token;
  if (!credential || typeof credential !== "string") {
    throw new AppError("Google credential token is required", 400);
  }

  const { user, accessToken, refreshToken, isNewUser } =
    await authService.loginWithGoogle(credential);

  res.cookie("refreshToken", refreshToken, getRefreshTokenCookieOptions(req));

  const responseData = formatAuthResponse(user, accessToken);
  responseData.isNewUser = isNewUser;
  console.debug("[auth] googleAuthUser: userId=%s, refreshTokenCookieSet=%s", user._id, Boolean(refreshToken));

  return res.status(isNewUser ? 201 : 200).json(responseData);
});

/**
 * @desc    Refresh Access Token
 * @route   POST /api/auth/refresh-token or /api/auth/refresh
 * @access  Public
 */
export const refreshAccessToken = asyncHandler(async (req, res) => {
  // Cookie-only refresh token exchange. Body/header fallbacks are intentionally
  // removed so the HttpOnly cookie remains the single source of truth.
  const incomingRefreshToken = req.cookies?.refreshToken;

  console.debug("[auth] refreshAccessToken: cookiePresent=%s", Boolean(incomingRefreshToken));

  try {
    const { user, accessToken, refreshToken } = await authService.refreshSession(
      incomingRefreshToken
    );

    res.cookie("refreshToken", refreshToken, getRefreshTokenCookieOptions(req));
    return res
      .status(200)
      .json(formatAuthResponse(user, accessToken));
  } catch (error) {
    if (error?.statusCode === 401 || error?.statusCode === 403) {
      clearAuthCookies(req, res);
    }
    throw error;
  }
});

/**
 * @desc    Logout user & clear cookie
 * @route   POST /api/auth/logout
 * @access  Public / Private
 */
export const logoutUser = asyncHandler(async (req, res) => {
  console.debug("[auth] logoutUser: called, userId=%s, cookiePresent=%s", req.user?._id, Boolean(req.cookies?.refreshToken));

  let userId = req.user?._id;

  // 1. If req.user is absent, attempt resolving userId from Authorization header
  if (!userId && req.headers?.authorization?.startsWith("Bearer ")) {
    try {
      const token = req.headers.authorization.split(" ")[1];
      const decoded = verifyAccessToken(token);
      userId = decoded.userId || decoded.id;
    } catch (err) {
      console.debug?.("logoutUser access token verification skipped:", err.message);
    }
  }

  // 2. Fall back to resolving userId from the HttpOnly refresh cookie only
  const refreshToken = req.cookies?.refreshToken;
  if (!userId && refreshToken) {
    try {
      const decoded = verifyRefreshToken(refreshToken);
      userId = decoded.userId || decoded.id;
    } catch (err) {
      console.debug?.("logoutUser refresh token verification skipped:", err.message);
    }
  }

  // 3. Invalidate refresh token in MongoDB
  if (userId) {
    await authService.logout(userId);
  } else if (refreshToken && typeof refreshToken === "string") {
    await UserModel.findOneAndUpdate(
      { refreshToken: hashRefreshToken(refreshToken) },
      { refreshToken: "" }
    );
  }

  // 4. Clear client-side cookies with matching attributes
  clearAuthCookies(req, res);
  return res.status(200).json({
    success: true,
    message: "Logged out successfully",
  });
});

/**
 * @desc    Get current user profile
 * @route   GET /api/auth/me
 * @access  Private
 */
export const getMe = asyncHandler(async (req, res) => {
  if (!req.user) {
    throw new AppError("User not found", 404);
  }

  const rawUser =
    typeof req.user.toJSON === "function" ? req.user.toJSON() : { ...req.user };

  const {
    password: _password,
    refreshToken: _refreshToken,
    googleRefreshToken: _googleRefreshToken,
    resetPasswordToken: _resetPasswordToken,
    resetPasswordExpires: _resetPasswordExpires,
    tokenVersion: _tokenVersion,
    __v: _v,
    ...safeUser
  } = rawUser;

  const user = {
    ...safeUser,
    id: safeUser.id || safeUser._id,
    status: safeUser.status || deriveStatus(safeUser),
    isGoogleCalendarConnected: Boolean(
      safeUser.isGoogleCalendarConnected ?? _googleRefreshToken
    ),
  };

  return res.status(200).json({
    success: true,
    user,
  });
});

/**
 * @desc    Disconnect Google Calendar for the authenticated user
 * @route   POST /api/auth/google/calendar/disconnect
 * @access  Private
 */
export const disconnectGoogleCalendar = asyncHandler(async (req, res) => {
  await UserModel.findByIdAndUpdate(req.user._id, {
    $set: { googleRefreshToken: "" },
  });

  return res.status(200).json({
    success: true,
    isGoogleCalendarConnected: false,
    message: "Google Calendar disconnected.",
  });
});

const getCalendarStateCookieOptions = (req) => {
  const isTest = process.env.NODE_ENV === "test";
  const forwardedProto = String(req?.headers?.["x-forwarded-proto"] || "")
    .split(",")[0]
    .trim()
    .toLowerCase();
  const isHttps =
    !isTest &&
    (Boolean(req?.secure) ||
      forwardedProto === "https" ||
      process.env.NODE_ENV === "production");

  return {
    httpOnly: true,
    secure: isHttps,
    sameSite: "lax",
    path: "/api/auth/google",
    maxAge: 10 * 60 * 1000, // 10 minutes
  };
};

const resolveRequestUserId = (req) => {
  if (req.user?._id) return String(req.user._id);

  if (req.headers?.authorization?.startsWith("Bearer ")) {
    try {
      const token = req.headers.authorization.split(" ")[1];
      const decoded = verifyAccessToken(token);
      return String(decoded.userId || decoded.id || "");
    } catch {
      // Fall through to cookie checks
    }
  }

  if (req.cookies?.accessToken) {
    try {
      const decoded = verifyAccessToken(req.cookies.accessToken);
      return String(decoded.userId || decoded.id || "");
    } catch {
      // Fall through to refresh cookie
    }
  }

  if (req.cookies?.refreshToken) {
    try {
      const decoded = verifyRefreshToken(req.cookies.refreshToken);
      return String(decoded.userId || decoded.id || "");
    } catch {
      return "";
    }
  }

  return "";
};

/**
 * @desc    Initiate Google Calendar OAuth 2.0 consent redirect
 * @route   GET /api/auth/google/calendar/connect
 * @access  Private (via session cookie or Bearer token)
 */
export const connectGoogleCalendar = asyncHandler(async (req, res) => {
  const frontendUrl = config.FRONTEND_URL || config.CLIENT_URL;
  const userId = resolveRequestUserId(req);

  if (!userId) {
    return res.redirect(`${frontendUrl}/login`);
  }

  const user = await UserModel.findById(userId)
    .select("isActive approvalStatus")
    .lean();

  if (!user || !user.isActive || user.approvalStatus !== "approved") {
    return res.redirect(`${frontendUrl}/login`);
  }

  const nonce = crypto.randomBytes(24).toString("hex");
  const state = jwt.sign(
    { userId, nonce, purpose: "google_calendar_connect" },
    config.ACCESS_TOKEN_SECRET,
    { algorithm: "HS256", expiresIn: "10m" }
  );

  res.cookie("gc_oauth_nonce", nonce, getCalendarStateCookieOptions(req));

  try {
    const authUrl = generateCalendarConnectUrl(state);
    return res.redirect(authUrl);
  } catch (err) {
    console.error("[google-calendar] Failed to build OAuth URL:", err.message);
    return res.redirect(`${frontendUrl}/settings?calendar=error#integrations`);
  }
});

/**
 * @desc    Handle Google Calendar OAuth 2.0 callback & store refresh token
 * @route   GET /api/auth/google/callback
 * @access  Public (protected by signed state + HttpOnly nonce cookie)
 */
export const googleCalendarCallback = asyncHandler(async (req, res) => {
  const frontendUrl = config.FRONTEND_URL || config.CLIENT_URL;
  const clearOpts = { ...getCalendarStateCookieOptions(req) };
  delete clearOpts.maxAge;

  const { code, state, error: oauthError } = req.query || {};
  const cookieNonce = req.cookies?.gc_oauth_nonce;
  res.clearCookie("gc_oauth_nonce", clearOpts);

  if (oauthError || !code || typeof code !== "string" || !state || typeof state !== "string") {
    return res.redirect(`${frontendUrl}/settings?calendar=error#integrations`);
  }

  let decodedState;
  try {
    decodedState = jwt.verify(state, config.ACCESS_TOKEN_SECRET, {
      algorithms: ["HS256"],
    });
  } catch {
    return res.redirect(`${frontendUrl}/settings?calendar=error#integrations`);
  }

  if (
    decodedState?.purpose !== "google_calendar_connect" ||
    !decodedState?.userId ||
    !decodedState?.nonce ||
    !cookieNonce
  ) {
    return res.redirect(`${frontendUrl}/settings?calendar=error#integrations`);
  }

  const expectedBuf = Buffer.from(String(decodedState.nonce));
  const cookieBuf = Buffer.from(String(cookieNonce));
  const nonceMatches =
    expectedBuf.length === cookieBuf.length &&
    crypto.timingSafeEqual(expectedBuf, cookieBuf);

  if (!nonceMatches) {
    return res.redirect(`${frontendUrl}/settings?calendar=error#integrations`);
  }

  try {
    const tokens = await exchangeCodeForTokens(code);
    const updatePayload = {};
    if (tokens?.refresh_token) {
      updatePayload.googleRefreshToken = encryptToken(tokens.refresh_token);
    }

    if (Object.keys(updatePayload).length > 0) {
      await UserModel.findByIdAndUpdate(decodedState.userId, {
        $set: updatePayload,
      });
    } else {
      const existing = await UserModel.findById(decodedState.userId)
        .select("googleRefreshToken")
        .lean();
      if (!existing?.googleRefreshToken) {
        return res.redirect(`${frontendUrl}/settings?calendar=error#integrations`);
      }
    }

    return res.redirect(`${frontendUrl}/settings?calendar=connected#integrations`);
  } catch (err) {
    console.error("[google-calendar] OAuth callback failed:", err.message);
    return res.redirect(`${frontendUrl}/settings?calendar=error#integrations`);
  }
});

/**
 * @desc    Forgot Password - Request reset link
 * @route   POST /api/auth/forgot-password
 * @access  Public
 */
export const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body ?? {};

  if (typeof email !== "string" || !email.trim()) {
    throw new AppError("Please enter your email address", 400);
  }

  const cleanEmail = email.trim().toLowerCase();
  if (!EMAIL_REGEX.test(cleanEmail)) {
    return res.status(200).json({
      success: true,
      message: RESET_SUCCESS_MESSAGE,
    });
  }

  const user = await UserModel.findOne({ email: cleanEmail });

  // Verify account eligibility before generating a token or dispatching email,
  // while keeping the HTTP response generic to prevent email enumeration.
  if (!isEligibleForPasswordReset(user)) {
    return res.status(200).json({
      success: true,
      message: RESET_SUCCESS_MESSAGE,
    });
  }

  // Per-email cooldown: prevent email bombing and overwriting a just-issued token
  const existingExpiryMs = user.resetPasswordExpires
    ? new Date(user.resetPasswordExpires).getTime()
    : 0;
  if (existingExpiryMs > Date.now() + (RESET_TOKEN_TTL_MS - RESET_EMAIL_COOLDOWN_MS)) {
    return res.status(200).json({
      success: true,
      message: RESET_SUCCESS_MESSAGE,
    });
  }

  const resetToken = crypto.randomBytes(32).toString("hex");
  const hashedToken = crypto
    .createHash("sha256")
    .update(resetToken)
    .digest("hex");

  user.resetPasswordToken = hashedToken;
  user.resetPasswordExpires = new Date(Date.now() + RESET_TOKEN_TTL_MS);
  await user.save({ validateBeforeSave: false });

  // Send password reset email asynchronously to avoid timing side-channels
  // that reveal whether an email is registered and eligible.
  const resetUrl = `${config.CLIENT_URL}/reset-password?token=${resetToken}`;
  Promise.resolve()
    .then(() =>
      sendEmail({
        to: user.email,
        fromName: BRAND.COMPANY_NAME,
        subject: `Password Reset Request - ${BRAND.COMPANY_NAME}`,
        html: forgotPasswordTemplate({ name: user.name, resetUrl }),
      })
    )
    .then(async (emailResult) => {
      if (!emailResult?.success) {
        console.error(
          "Password reset email delivery failed:",
          emailResult?.error || "unknown error"
        );
        await clearResetTokenIfMatches(user._id, hashedToken);
      }
    })
    .catch(async (err) => {
      console.error("Password reset email dispatch error:", err?.message || err);
      await clearResetTokenIfMatches(user._id, hashedToken);
    });

  // Never return resetToken or resetUrl in HTTP response in any environment
  return res.status(200).json({
    success: true,
    message: RESET_SUCCESS_MESSAGE,
  });
});

/**
 * @desc    Reset Password using token
 * @route   POST /api/auth/reset-password
 * @access  Public
 */
export const resetPassword = asyncHandler(async (req, res) => {
  const { token, newPassword } = req.body ?? {};

  if (typeof token !== "string" || !token.trim() || typeof newPassword !== "string") {
    throw new AppError("Reset token and new password are required", 400);
  }

  const passwordError = getPasswordStrengthError(newPassword);
  if (passwordError) {
    throw new AppError(passwordError, 400);
  }

  const hashedToken = crypto
    .createHash("sha256")
    .update(token.trim())
    .digest("hex");

  const hashedPassword = await bcrypt.hash(newPassword, 12);

  // Atomically claim and consume the reset token so concurrent requests cannot reuse it.
  // Also enforce active, approved, and non-Google-only eligibility at write time.
  const user = await UserModel.findOneAndUpdate(
    {
      resetPasswordToken: hashedToken,
      resetPasswordExpires: { $gt: new Date() },
      isActive: true,
      approvalStatus: "approved",
      $or: [
        { googleId: { $exists: false } },
        { googleId: null },
        { googleId: "" },
        { password: { $exists: true, $nin: [null, ""] } },
      ],
    },
    {
      $set: {
        password: hashedPassword,
        passwordChangedAt: new Date(),
        refreshToken: "",
      },
      $inc: { tokenVersion: 1 },
      $unset: {
        resetPasswordToken: 1,
        resetPasswordExpires: 1,
      },
    },
    { new: true }
  );

  if (!user) {
    throw new AppError("Password reset link is invalid or has expired", 400);
  }

  clearAuthCookies(req, res);

  return res.status(200).json({
    success: true,
    message: "Password has been successfully reset. You can now log in.",
  });
});

export default {
  registerUser,
  loginUser,
  googleAuthUser,
  refreshAccessToken,
  logoutUser,
  getMe,
  connectGoogleCalendar,
  googleCalendarCallback,
  disconnectGoogleCalendar,
  forgotPassword,
  resetPassword,
};
