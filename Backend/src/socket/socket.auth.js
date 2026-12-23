import jwt from "jsonwebtoken";
import UserModel from "../models/user.model.js";
import config from "../config/config.js";

const parseCookieToken = (cookieHeader = "") => {
  if (!cookieHeader || typeof cookieHeader !== "string") return null;
  const pairs = cookieHeader.split(";");
  for (const pair of pairs) {
    const idx = pair.indexOf("=");
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    if (key === "accessToken") {
      return decodeURIComponent(pair.slice(idx + 1).trim());
    }
  }
  return null;
};

export const extractSocketToken = (socket) => {
  const authToken = socket?.handshake?.auth?.token;
  if (typeof authToken === "string" && authToken.trim()) {
    return authToken.replace(/^Bearer\s+/i, "").trim();
  }

  const headerAuth = socket?.handshake?.headers?.authorization;
  if (typeof headerAuth === "string" && headerAuth.startsWith("Bearer ")) {
    return headerAuth.slice(7).trim();
  }

  const cookieToken = parseCookieToken(socket?.handshake?.headers?.cookie);
  if (cookieToken) {
    return cookieToken;
  }

  return null;
};

/**
 * Socket.IO handshake authentication middleware.
 * Verifies JWT access token and loads authoritative user record from MongoDB.
 */
export const createSocketAuthMiddleware = ({
  userModel = UserModel,
  jwtLib = jwt,
} = {}) => {
  return async (socket, next) => {
    try {
      const token = extractSocketToken(socket);
      if (!token) {
        return next(new Error("Authentication required"));
      }

      const secret =
        config?.ACCESS_TOKEN_SECRET || process.env.ACCESS_TOKEN_SECRET;
      if (!secret) {
        return next(new Error("Server authentication misconfigured"));
      }

      const decoded = jwtLib.verify(token, secret, { algorithms: ["HS256"] });
      const userId = decoded?.userId || decoded?.id;
      if (!userId) {
        return next(new Error("Invalid token payload"));
      }

      const user = await userModel
        .findById(userId)
        .select("-password -refreshToken -resetPasswordToken -resetPasswordExpires")
        .lean();

      if (!user) {
        return next(new Error("User session expired"));
      }
      if (!user.isActive) {
        return next(new Error("Account deactivated"));
      }
      if (user.approvalStatus === "pending") {
        return next(new Error("Account pending approval"));
      }
      if (user.approvalStatus === "revoked") {
        return next(new Error("Account revoked"));
      }
      if (
        typeof decoded.tokenVersion === "number" &&
        decoded.tokenVersion !== (user.tokenVersion || 0)
      ) {
        return next(new Error("Session revoked"));
      }

      socket.user = user;
      socket.userId = String(user._id);
      return next();
    } catch (error) {
      return next(new Error("Invalid or expired token"));
    }
  };
};

export default createSocketAuthMiddleware;
