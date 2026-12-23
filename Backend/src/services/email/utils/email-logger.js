export const sanitizeLogMessage = (message, { maskEmails = false } = {}) => {
  let sanitized = String(message || "");

  // Mask key=value or key: value style secrets and tokens
  sanitized = sanitized.replace(
    /(password|pass|secret|key|auth|authorization|token|apiKey|api_key|x-api-key)\s*[:=]\s*\S+/gi,
    "$1=***",
  );

  // Mask Resend API keys (re_...)
  sanitized = sanitized.replace(/\bre_[A-Za-z0-9_-]{8,}\b/g, "re_***");

  // Mask Bearer / Basic tokens
  sanitized = sanitized.replace(/(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi, "$1 ***");

  // Mask token query parameters in URLs
  sanitized = sanitized.replace(/([?&](?:token|secret|key|code|signature)=)[^&\s"']+/gi, "$1***");

  if (maskEmails) {
    sanitized = sanitized.replace(
      /([a-zA-Z0-9_.-]+)@([a-zA-Z0-9_.-]+)\.([a-zA-Z]{2,10})/g,
      "***@***.***",
    );
  }

  return sanitized;
};

export const emailLogger = {
  info(provider, message, meta = {}) {
    const safeMsg = sanitizeLogMessage(message);
    const prefix = provider ? `[Email:${provider}]` : "[Email]";
    if (meta && Object.keys(meta).length > 0) {
      console.log(`${prefix} ${safeMsg}`, sanitizeMeta(meta));
    } else {
      console.log(`${prefix} ${safeMsg}`);
    }
  },

  warn(provider, message, meta = {}) {
    const safeMsg = sanitizeLogMessage(message);
    const prefix = provider ? `[Email:${provider}]` : "[Email]";
    if (meta && Object.keys(meta).length > 0) {
      console.warn(`${prefix} ${safeMsg}`, sanitizeMeta(meta));
    } else {
      console.warn(`${prefix} ${safeMsg}`);
    }
  },

  error(provider, message, error = null, meta = {}) {
    const safeMsg = sanitizeLogMessage(message);
    const errorCode = error?.code || error?.name || error?.statusCode || undefined;
    const errorDetail = error?.message ? sanitizeLogMessage(error.message) : undefined;
    const prefix = provider ? `[Email:${provider}]` : "[Email]";

    const details = {
      ...(errorCode ? { errorCode } : {}),
      ...(errorDetail ? { detail: errorDetail } : {}),
      ...sanitizeMeta(meta),
    };

    if (Object.keys(details).length > 0) {
      console.error(`${prefix} ${safeMsg}`, details);
    } else {
      console.error(`${prefix} ${safeMsg}`);
    }
  },
};

const SENSITIVE_META_KEYS = new Set([
  "password",
  "pass",
  "secret",
  "apikey",
  "api_key",
  "x-api-key",
  "token",
  "resettoken",
  "invitationtoken",
  "auth",
  "authorization",
  "cookie",
  "html",
  "text",
]);

function sanitizeMeta(meta) {
  if (!meta || typeof meta !== "object") return {};
  const clean = {};
  for (const [key, value] of Object.entries(meta)) {
    if (SENSITIVE_META_KEYS.has(key.toLowerCase())) {
      clean[key] = "***";
    } else if (typeof value === "string") {
      clean[key] = sanitizeLogMessage(value);
    } else if (typeof value === "number" || typeof value === "boolean" || value === null) {
      clean[key] = value;
    }
  }
  return clean;
}

export default emailLogger;
