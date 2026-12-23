import dotenv from "dotenv";
dotenv.config();

export const config = {
  PORT: Number(process.env.PORT) || 5050,
  NODE_ENV: process.env.NODE_ENV || "development",
  MONGO_URI: process.env.MONGO_URI,
  ACCESS_TOKEN_SECRET: process.env.ACCESS_TOKEN_SECRET,
  REFRESH_TOKEN_SECRET: process.env.REFRESH_TOKEN_SECRET,
  ACCESS_TOKEN_EXPIRES_IN: process.env.ACCESS_TOKEN_EXPIRES_IN || "15m",
  REFRESH_TOKEN_EXPIRES_IN: process.env.REFRESH_TOKEN_EXPIRES_IN || "7d",
  FRONTEND_URL: (process.env.FRONTEND_URL || process.env.CLIENT_URL || "http://localhost:5173")
    .trim()
    .replace(/\/+$/, ""),
  CLIENT_URL: process.env.CLIENT_URL
    ? process.env.CLIENT_URL.trim().replace(/\/+$/, "")
    : "http://localhost:5173",
  LOCAL_CLIENT_URL: process.env.LOCAL_CLIENT_URL
    ? process.env.LOCAL_CLIENT_URL.trim().replace(/\/+$/, "")
    : "http://localhost:5173",
  CORS_ORIGINS: process.env.CORS_ORIGINS || "",
  COOKIE_DOMAIN: process.env.COOKIE_DOMAIN
    ? process.env.COOKIE_DOMAIN.trim()
    : undefined,
  IMAGEKIT_PRIVATE_KEY: process.env.IMAGEKIT_PRIVATE_KEY,
  IMAGEKIT_PUBLIC_KEY: process.env.IMAGEKIT_PUBLIC_KEY,
  IMAGEKIT_URL_ENDPOINT: process.env.IMAGEKIT_URL_ENDPOINT,
  MAX_FILE_SIZE_BYTES:
    Number(process.env.MAX_FILE_SIZE_BYTES) || 5 * 1024 * 1024, // 5 MB
  MAX_WORKSPACE_FILE_SIZE_BYTES:
    Number(process.env.MAX_WORKSPACE_FILE_SIZE_BYTES) || 50 * 1024 * 1024, // 50 MB
  TRASH_RETENTION_DAYS: Number(process.env.TRASH_RETENTION_DAYS) || 30,
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
  GOOGLE_CALLBACK_URL:
    process.env.GOOGLE_CALLBACK_URL ||
    `${(process.env.CLIENT_URL || "http://localhost:5173").trim().replace(/\/+$/, "")}/auth/google/callback`,
  GOOGLE_CALENDAR_REFRESH_TOKEN: process.env.GOOGLE_CALENDAR_REFRESH_TOKEN || "",
  GOOGLE_CALENDAR_ID: process.env.GOOGLE_CALENDAR_ID || "primary",
  TOKEN_ENCRYPTION_KEY: process.env.TOKEN_ENCRYPTION_KEY || "",
  SMTP_HOST: process.env.SMTP_HOST,
  SMTP_PORT: Number(process.env.SMTP_PORT) || 587,
  SMTP_SECURE: process.env.SMTP_SECURE === "true",
  SMTP_EMAIL: process.env.SMTP_EMAIL || process.env.SMTP_USER,
  SMTP_APP_PASSWORD: process.env.SMTP_APP_PASSWORD || process.env.SMTP_PASS,
  INVITATION_EXPIRY_HOURS: Number(process.env.INVITATION_EXPIRY_HOURS) || 48,
};

export default config;

/**
 * Validate critical runtime secrets and configuration on server startup.
 * Fails fast before accepting requests if JWT secrets or DB URI are absent.
 */
export const validateConfig = () => {
  const missing = [];
  if (!config.MONGO_URI) missing.push("MONGO_URI");
  if (!config.ACCESS_TOKEN_SECRET) missing.push("ACCESS_TOKEN_SECRET");
  if (!config.REFRESH_TOKEN_SECRET) missing.push("REFRESH_TOKEN_SECRET");

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment configuration: ${missing.join(", ")}`
    );
  }

  if (config.NODE_ENV === "production") {
    if (String(config.ACCESS_TOKEN_SECRET).length < 32) {
      console.warn(
        "[Security Warning] ACCESS_TOKEN_SECRET is shorter than 32 characters in production."
      );
    }
    if (String(config.REFRESH_TOKEN_SECRET).length < 32) {
      console.warn(
        "[Security Warning] REFRESH_TOKEN_SECRET is shorter than 32 characters in production."
      );
    }
  }
};
