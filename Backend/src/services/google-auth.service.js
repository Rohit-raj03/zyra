import { OAuth2Client } from "google-auth-library";
import config from "../config/config.js";

export const googleAuthClient = new OAuth2Client(config.GOOGLE_CLIENT_ID);

/**
 * Verify Google ID Token using google-auth-library
 * @param {string} credential - Raw Google ID token JWT received from frontend
 * @returns {Promise<{ googleId: string, email: string, name: string, avatar: string, isEmailVerified: boolean }>}
 */
export const verifyGoogleToken = async (credential) => {
  if (!credential) {
    const error = new Error("Google credential token is required");
    error.statusCode = 400;
    throw error;
  }

  try {
    const ticket = await googleAuthClient.verifyIdToken({
      idToken: credential,
      audience: config.GOOGLE_CLIENT_ID,
    });

    const payload = ticket.getPayload();

    if (!payload) {
      const error = new Error("Unable to retrieve Google user payload");
      error.statusCode = 401;
      throw error;
    }

    if (!payload.email_verified) {
      const error = new Error("Google email address is not verified");
      error.statusCode = 401;
      throw error;
    }

    return {
      googleId: payload.sub,
      email: payload.email.toLowerCase().trim(),
      name: payload.name || "Google User",
      avatar: payload.picture || "",
      isEmailVerified: Boolean(payload.email_verified),
    };
  } catch (err) {
    if (err.statusCode) throw err;
    const error = new Error("Invalid or expired Google authentication token");
    error.statusCode = 401;
    throw error;
  }
};

export const GOOGLE_CALENDAR_SCOPE =
  "https://www.googleapis.com/auth/calendar.events";

/**
 * Create an OAuth2Client configured for the server-side authorization code flow.
 */
export const createGoogleOAuthClient = () => {
  if (!config.GOOGLE_CLIENT_ID || !config.GOOGLE_CLIENT_SECRET) {
    const error = new Error(
      "Google OAuth is not configured on the server. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET."
    );
    error.statusCode = 503;
    throw error;
  }

  return new OAuth2Client(
    config.GOOGLE_CLIENT_ID,
    config.GOOGLE_CLIENT_SECRET,
    config.GOOGLE_CALLBACK_URL
  );
};

/**
 * Build the Google OAuth consent URL requesting offline Calendar access.
 */
export const generateCalendarConnectUrl = (state) => {
  const oauthClient = createGoogleOAuthClient();
  return oauthClient.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: true,
    scope: [GOOGLE_CALENDAR_SCOPE],
    state,
  });
};

/**
 * Exchange an authorization code from Google's callback for OAuth tokens.
 */
export const exchangeCodeForTokens = async (code) => {
  const oauthClient = createGoogleOAuthClient();
  const { tokens } = await oauthClient.getToken(code);
  return tokens;
};

export default {
  verifyGoogleToken,
  createGoogleOAuthClient,
  generateCalendarConnectUrl,
  exchangeCodeForTokens,
  GOOGLE_CALENDAR_SCOPE,
};

