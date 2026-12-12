import crypto from "node:crypto";
import mongoose from "mongoose";
import UserModel from "../models/user.model.js";
import Invitation from "../models/invitation.model.js";
import {
  generateAccessAndRefreshTokens,
  verifyRefreshToken,
} from "../utils/generateToken.js";
import { generateInvitationToken } from "../utils/invitationToken.js";
import { verifyGoogleToken } from "./google-auth.service.js";
import { AppError } from "../utils/appError.util.js";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 6;
const MAX_PASSWORD_LENGTH = 128;

const normalizeName = (name) =>
  typeof name === "string" ? name.trim().replace(/\s+/g, " ") : "";

const isValidEmail = (email) =>
  typeof email === "string" && EMAIL_REGEX.test(email.trim());

/**
 * Synchronize any pending invitation to accepted upon successful login
 */
const syncInvitationOnLogin = async (userId, email) => {
  if (mongoose.connection?.readyState !== 1) return;
  try {
    const validUserId = mongoose.isValidObjectId(userId) ? userId : null;
    const clean = (email || "").toLowerCase().trim();
    const filter = validUserId
      ? { $or: [{ userId: validUserId }, { email: clean }], status: "pending" }
      : { email: clean, status: "pending" };
    await Invitation.updateMany(filter, {
      $set: { status: "accepted", acceptedAt: new Date() },
    });
  } catch (err) {
    console.error("Error syncing invitation on login:", err.message);
  }
};

/**
 * SHA-256 hash helper for secure refresh token storage
 */
export const hashRefreshToken = (token) => {
  if (!token || typeof token !== "string") return "";
  return crypto.createHash("sha256").update(token).digest("hex");
};

/**
 * Validate whether a user is eligible to log in (active, approved, not pending, not rejected)
 */
const validateUserLoginEligibility = async (user, cleanEmail) => {
  if (!user.isActive) {
    const pendingInvitation = await Invitation.findOne({
      $or: [{ userId: user._id }, { email: cleanEmail }],
      status: "pending",
    });

    if (pendingInvitation) {
      const error = new Error(
        "Your verification is pending. Please wait for an administrator to approve your account."
      );
      error.statusCode = 403;
      error.code = "PENDING_APPROVAL";
      throw error;
    }

    const error = new Error("Your account is deactivated. Please contact an administrator.");
    error.statusCode = 403;
    error.code = "ACCOUNT_DEACTIVATED";
    throw error;
  }

  if (user.approvalStatus === "pending") {
    const error = new Error(
      "Your account is pending administrator approval. Please wait for an administrator to approve your account."
    );
    error.statusCode = 403;
    error.code = "PENDING_APPROVAL";
    throw error;
  }

  if (user.approvalStatus === "revoked") {
    const error = new Error(
      "Your account access has been revoked by an administrator."
    );
    error.statusCode = 403;
    error.code = "ACCOUNT_REVOKED";
    throw error;
  }
};

/**
 * Finalize authenticated session, synchronize invitation, hash refresh token, and return payload
 */
const finalizeUserSession = async (user, cleanEmail) => {
  const { accessToken, refreshToken } = generateAccessAndRefreshTokens(
    user,
    user.role
  );

  user.refreshToken = hashRefreshToken(refreshToken);
  user.lastActive = new Date();

  await Promise.all([
    syncInvitationOnLogin(user._id, cleanEmail),
    user.save({ validateBeforeSave: false }),
  ]);

  console.debug("[auth] finalizeUserSession: userId=%s, refreshTokenSet=%s", user._id, Boolean(user.refreshToken));

  return { user, accessToken, refreshToken };
};

/**
 * Check whether a user's email has an active or accepted invitation
 */
const checkIsUserInvited = async (email) => {
  if (mongoose.connection?.readyState !== 1) return false;
  try {
    const existingInvitation = await Invitation.findOne({
      email,
      status: { $in: ["pending", "accepted"] },
    });
    return Boolean(existingInvitation);
  } catch (err) {
    console.warn("checkIsUserInvited query failed:", err.message);
    return false;
  }
};

/**
 * Auto-create pending invitation record for self-registered users awaiting admin approval
 */
const createPendingSelfRegistrationInvitation = async (user, cleanEmail) => {
  if (mongoose.connection?.readyState !== 1) return;
  try {
    const existingInv = await Invitation.findOne({
      $or: [{ userId: user._id }, { email: cleanEmail }],
    });
    if (!existingInv) {
      const { tokenHash } = generateInvitationToken();
      await Invitation.create({
        userId: user._id,
        name: user.name,
        email: cleanEmail,
        role: "member",
        jobTitle: user.jobTitle || "Team Member",
        tokenHash,
        status: "pending",
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        invitedBy: user._id,
      });
    }
  } catch (invErr) {
    console.error("Auto-create invitation error on registration:", invErr.message);
  }
};

/**
 * Register a new user with email and password
 */
export const register = async ({ name, email, password, role, jobTitle }) => {
  const cleanName = normalizeName(name);
  if (!cleanName || typeof email !== "string" || typeof password !== "string") {
    throw new AppError("Name, email, and password are required", 400);
  }

  const cleanEmail = email.toLowerCase().trim();
  if (!isValidEmail(cleanEmail)) {
    throw new AppError("Please enter a valid email address", 400);
  }

  if (password.length < MIN_PASSWORD_LENGTH || !password.trim()) {
    throw new AppError(
      `Password must be at least ${MIN_PASSWORD_LENGTH} characters long`,
      400
    );
  }

  if (password.length > MAX_PASSWORD_LENGTH) {
    throw new AppError(
      `Password must not exceed ${MAX_PASSWORD_LENGTH} characters`,
      400
    );
  }

  const existingUser = await UserModel.findOne({ email: cleanEmail });
  if (existingUser) {
    throw new AppError("Email already registered", 409);
  }

  // Security (SEC-01): Public registration always assigns standard 'member' role
  // Elevated roles (admin, manager) can only be assigned by administrators via admin routes
  const userRole = "member";

  const isInvited = await checkIsUserInvited(cleanEmail);
  const approvalStatus = isInvited ? "approved" : "pending";

  let user;
  try {
    user = await UserModel.create({
      name: cleanName,
      email: cleanEmail,
      password,
      role: userRole,
      jobTitle:
        typeof jobTitle === "string" && jobTitle.trim()
          ? jobTitle.trim()
          : "Team Member",
      isActive: true,
      approvalStatus,
    });
  } catch (err) {
    if (err?.code === 11000) {
      throw new AppError("Email already registered", 409);
    }
    throw err;
  }

  if (approvalStatus === "pending") {
    await createPendingSelfRegistrationInvitation(user, cleanEmail);
    return {
      user,
      accessToken: null,
      refreshToken: null,
      message:
        "Registration successful. Your account is pending administrator approval.",
    };
  }

  return await finalizeUserSession(user, cleanEmail);
};

/**
 * Authenticate existing user with email and password
 */
export const login = async ({ email, password }) => {
  if (
    typeof email !== "string" ||
    !email.trim() ||
    typeof password !== "string" ||
    !password
  ) {
    throw new AppError("Email and password are required", 400);
  }

  const cleanEmail = email.toLowerCase().trim();
  const user = await UserModel.findOne({ email: cleanEmail });

  if (!user || (!user.password && user.googleId)) {
    throw new AppError("Invalid email or password", 401);
  }

  const isPasswordValid = await user.comparePassword(password);
  if (!isPasswordValid) {
    throw new AppError("Invalid email or password", 401);
  }

  await validateUserLoginEligibility(user, cleanEmail);
  return await finalizeUserSession(user, cleanEmail);
};

/**
 * Authenticate or register user via verified Google ID Token
 */
export const loginWithGoogle = async (credential) => {
  const googleUser = await verifyGoogleToken(credential);
  const cleanEmail = (googleUser.email || "").toLowerCase().trim();

  // 1. Check if user already exists by Google ID
  let user = await UserModel.findOne({ googleId: googleUser.googleId });

  if (user) {
    await validateUserLoginEligibility(user, cleanEmail);
    const session = await finalizeUserSession(user, cleanEmail);
    return { ...session, isNewUser: false };
  }

  // 2. Check if user exists by verified email (Account Linking)
  user = await UserModel.findOne({ email: cleanEmail });

  if (user) {
    await validateUserLoginEligibility(user, cleanEmail);

    // Link Google account without touching existing password
    user.googleId = googleUser.googleId;
    user.isEmailVerified = true;
    if (!user.avatar && googleUser.avatar) {
      user.avatar = googleUser.avatar;
    }

    const session = await finalizeUserSession(user, cleanEmail);
    return { ...session, isNewUser: false };
  }

  // 3. New User Registration via Google
  const isInvited = await checkIsUserInvited(cleanEmail);
  const approvalStatus = isInvited ? "approved" : "pending";

  user = await UserModel.create({
    name: googleUser.name,
    email: cleanEmail,
    googleId: googleUser.googleId,
    avatar: googleUser.avatar,
    isEmailVerified: true,
    role: "member",
    jobTitle: "Team Member",
    isActive: true,
    approvalStatus,
  });

  if (approvalStatus === "pending") {
    await createPendingSelfRegistrationInvitation(user, cleanEmail);

    const error = new Error(
      "Your Google account has been registered, but is pending administrator approval before you can access the application."
    );
    error.statusCode = 403;
    error.code = "PENDING_APPROVAL";
    throw error;
  }

  const session = await finalizeUserSession(user, cleanEmail);
  return { ...session, isNewUser: true };
};

/**
 * Refresh access token using rotated refresh token
 */
export const refreshSession = async (incomingRefreshToken) => {
  console.debug("[auth] refreshSession: incomingTokenPresent=%s", Boolean(incomingRefreshToken));

  if (typeof incomingRefreshToken !== "string" || !incomingRefreshToken.trim()) {
    const error = new Error("Refresh token is required");
    error.statusCode = 401;
    throw error;
  }

  let decoded;
  try {
    decoded = verifyRefreshToken(incomingRefreshToken);
  } catch (err) {
    const error = new Error("Invalid or expired refresh token");
    error.statusCode = 401;
    throw error;
  }

  const userId = decoded.userId || decoded.id;
  const user = await UserModel.findById(userId);

  console.debug("[auth] refreshSession: userFound=%s, userRefreshTokenPresent=%s, userTokenVersion=%s, decodedTokenVersion=%s", Boolean(user), Boolean(user?.refreshToken), user?.tokenVersion, decoded.tokenVersion);

  if (
    !user ||
    !user.isActive ||
    user.approvalStatus === "pending" ||
    user.approvalStatus === "revoked"
  ) {
    throw new AppError("Session expired or user inactive", 401);
  }

  if (
    decoded.tokenVersion !== undefined &&
    decoded.tokenVersion !== (user.tokenVersion || 0)
  ) {
    throw new AppError(
      "Session invalidated due to password change. Please sign in again.",
      401,
      "TOKEN_REVOKED"
    );
  }

  // Reject empty/missing user.refreshToken
  if (!user.refreshToken) {
    throw new AppError(
      "Invalid or revoked refresh token. Please sign in again.",
      401
    );
  }

  const incomingHash = hashRefreshToken(incomingRefreshToken);
  const storedHash = user.refreshToken;

  const incomingBuffer = Buffer.from(incomingHash, "hex");
  const storedBuffer = Buffer.from(storedHash, "hex");

  const isMatch =
    incomingBuffer.length === storedBuffer.length &&
    crypto.timingSafeEqual(incomingBuffer, storedBuffer);

  console.debug("[auth] refreshSession: hashMatch=%s", isMatch);

  // Check token reuse / mismatch
  if (!isMatch) {
    user.refreshToken = "";
    await user.save({ validateBeforeSave: false });
    const error = new Error("Invalid or revoked refresh token. Please sign in again.");
    error.statusCode = 403;
    throw error;
  }

  // Rotate token
  const { accessToken, refreshToken: newRefreshToken } =
    generateAccessAndRefreshTokens(user, user.role);

  user.refreshToken = hashRefreshToken(newRefreshToken);
  user.lastActive = new Date();
  await user.save({ validateBeforeSave: false });

  return { user, accessToken, refreshToken: newRefreshToken };
};

/**
 * Logout and invalidate session
 */
export const logout = async (userId) => {
  if (userId) {
    await UserModel.findByIdAndUpdate(userId, { refreshToken: "" });
  }
  return true;
};

export default {
  register,
  login,
  loginWithGoogle,
  refreshSession,
  logout,
  hashRefreshToken,
};

