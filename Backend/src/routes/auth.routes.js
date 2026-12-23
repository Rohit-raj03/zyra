import express from "express";
import {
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
} from "../controllers/auth.controller.js";
import { protect, verifyCookieCsrf } from "../middlewares/auth.middleware.js";
import {
  authRateLimiter,
  passwordResetRateLimiter,
  refreshRateLimiter,
} from "../middlewares/rateLimit.middleware.js";

const router = express.Router();

// Public Authentication Routes (SEC-10: Rate limited against brute-force attacks)
router.post("/register", authRateLimiter, registerUser);
router.post("/login", authRateLimiter, loginUser);
router.post("/google", authRateLimiter, googleAuthUser);
router.get("/google/calendar/connect", connectGoogleCalendar);
router.get("/google/callback", googleCalendarCallback);
router.post(
  "/refresh-token",
  refreshRateLimiter,
  verifyCookieCsrf,
  refreshAccessToken
);
router.post("/refresh", refreshRateLimiter, verifyCookieCsrf, refreshAccessToken); // Alias
router.post("/logout", verifyCookieCsrf, logoutUser);
router.post("/forgot-password", passwordResetRateLimiter, forgotPassword);
router.post("/reset-password", passwordResetRateLimiter, resetPassword);

// Protected Authentication Routes
router.get("/me", protect, getMe);
router.post("/google/calendar/disconnect", protect, disconnectGoogleCalendar);

export default router;
