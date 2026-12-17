import dotenv from "dotenv";

dotenv.config();

export const EMAIL_PROVIDERS = Object.freeze({
  GMAIL: "gmail",
  RESEND: "resend",
});

export const DEFAULT_RESEND_CONFIG = Object.freeze({
  DOMAIN: String(process.env.RESEND_DOMAIN || "").trim(),
  REGION: String(process.env.RESEND_REGION || "").trim(),
  FROM_NAME: String(process.env.RESEND_FROM_NAME || "").trim(),
  FROM_EMAIL: String(process.env.RESEND_FROM_EMAIL || "").trim(),
});

const GMAIL_DOMAIN_REGEX = /@(gmail\.com|googlemail\.com)$/i;

/**
 * Checks whether an email address belongs to a Gmail consumer domain.
 * Resend must never use a Gmail address in the From field.
 *
 * @param {string} email
 * @returns {boolean}
 */
export const isGmailAddress = (email) => {
  if (typeof email !== "string") return false;
  return GMAIL_DOMAIN_REGEX.test(email.trim());
};

/**
 * Build email configuration from environment variables.
 * Provider selection is strictly determined by NODE_ENV:
 * - production -> resend
 * - anything else (development, test, etc.) -> gmail
 *
 * @param {NodeJS.ProcessEnv|Record<string, string|undefined>} [env=process.env]
 * @returns {object}
 */
export const getEmailConfig = (env = process.env) => {
  const nodeEnv = String(env.NODE_ENV || "development")
    .trim()
    .toLowerCase();
  const isProduction = nodeEnv === "production";
  const provider = isProduction
    ? EMAIL_PROVIDERS.RESEND
    : EMAIL_PROVIDERS.GMAIL;

  const smtpPort = env.SMTP_PORT ? Number(env.SMTP_PORT) : undefined;
  const smtpSecure =
    env.SMTP_SECURE !== undefined
      ? String(env.SMTP_SECURE).trim().toLowerCase() === "true"
      : smtpPort === 465;

  const smtpEmail = String(env.SMTP_EMAIL || env.SMTP_USER || "").trim();
  const smtpPassword = String(
    env.SMTP_APP_PASSWORD || env.SMTP_PASS || "",
  ).trim();

  const resendFromEmail = String(env.RESEND_FROM_EMAIL || "").trim();
  const resendFromName = String(env.RESEND_FROM_NAME || "").trim();

  const replyTo = String(env.EMAIL_REPLY_TO || smtpEmail || "").trim() || null;

  return {
    environment: nodeEnv,
    isProduction,
    provider,
    clientUrl: String(env.CLIENT_URL || "")
      .trim()
      .replace(/\/+$/, ""),
    gmail: {
      host: String(env.SMTP_HOST || "").trim(),
      port: smtpPort,
      secure: smtpSecure,
      user: smtpEmail,
      pass: smtpPassword,
      fromName: String(env.SMTP_FROM_NAME || "").trim(),
      fromEmail: smtpEmail,
      connectionTimeout: 10000,
      greetingTimeout: 5000,
      socketTimeout: 15000,
    },
    resend: {
      apiKey: String(env.RESEND_API_KEY || "").trim(),
      domain: String(env.RESEND_DOMAIN || "").trim(),
      region: String(env.RESEND_REGION || "").trim(),
      fromName: resendFromName,
      fromEmail: resendFromEmail,
      replyTo,
    },
  };
};

/**
 * Validate credentials and configuration for the currently selected provider.
 * Never falls back to another provider when credentials are missing or invalid.
 *
 * @param {ReturnType<typeof getEmailConfig>} [cfg=getEmailConfig()]
 * @returns {{ valid: boolean, provider: string, missing: string[], errors: string[] }}
 */
export const validateEmailConfig = (cfg = getEmailConfig()) => {
  const missing = [];
  const errors = [];

  if (cfg.provider === EMAIL_PROVIDERS.RESEND) {
    if (!cfg.resend.apiKey) {
      missing.push("RESEND_API_KEY");
    }
    if (!cfg.resend.fromEmail) {
      missing.push("RESEND_FROM_EMAIL");
    } else if (isGmailAddress(cfg.resend.fromEmail)) {
      errors.push(
        "Resend From address cannot be a Gmail address. Use the verified zyra.cloudagentra.com domain.",
      );
    }
  } else {
    if (!cfg.gmail.user) {
      missing.push("SMTP_EMAIL");
    }
    if (!cfg.gmail.pass) {
      missing.push("SMTP_APP_PASSWORD");
    }
  }

  if (missing.length > 0) {
    errors.push(
      `Missing required ${cfg.provider} email configuration: ${missing.join(", ")}`,
    );
  }

  return {
    valid: missing.length === 0 && errors.length === 0,
    provider: cfg.provider,
    missing,
    errors,
  };
};

const emailConfig = getEmailConfig();
export default emailConfig;
