import { Resend } from "resend";
import {
  DEFAULT_RESEND_CONFIG,
  EMAIL_PROVIDERS,
  getEmailConfig,
  isGmailAddress,
} from "../../../config/email.config.js";
import { sanitizeDisplayName } from "../utils/email-validator.js";
import { emailLogger, sanitizeLogMessage } from "../utils/email-logger.js";

export const createResendProvider = ({ resendConfig, client: clientOverride } = {}) => {
  const resolvedCfg = resendConfig || getEmailConfig().resend;
  let resendClient = clientOverride || null;

  const getClient = () => {
    if (resendClient) return resendClient;
    if (!resolvedCfg.apiKey) {
      return null;
    }
    resendClient = new Resend(resolvedCfg.apiKey);
    return resendClient;
  };

  const validateConfiguration = () => {
    if (!resolvedCfg.apiKey) {
      return {
        valid: false,
        errorCode: "MISSING_RESEND_API_KEY",
        error: "RESEND_API_KEY is not configured for production email delivery.",
      };
    }

    const fromEmail = resolvedCfg.fromEmail || DEFAULT_RESEND_CONFIG.FROM_EMAIL;
    if (!fromEmail) {
      return {
        valid: false,
        errorCode: "MISSING_RESEND_FROM_EMAIL",
        error: "Resend From email address is not configured.",
      };
    }

    if (isGmailAddress(fromEmail)) {
      return {
        valid: false,
        errorCode: "INVALID_RESEND_FROM_DOMAIN",
        error:
          "Gmail addresses are prohibited in Resend's From field. Use hello@zyra.cloudagentra.com.",
      };
    }

    return { valid: true, fromEmail };
  };

  const verifyConnection = async () => {
    const check = validateConfiguration();
    if (!check.valid) {
      emailLogger.warn(EMAIL_PROVIDERS.RESEND, check.error, {
        errorCode: check.errorCode,
      });
      return {
        connected: false,
        provider: EMAIL_PROVIDERS.RESEND,
        message: check.error,
        error: check.error,
        errorCode: check.errorCode,
      };
    }

    try {
      const client = getClient();
      if (!client || typeof client.emails?.send !== "function") {
        throw new Error("Resend SDK client failed to initialize.");
      }

      return {
        connected: true,
        provider: EMAIL_PROVIDERS.RESEND,
        message: `Resend provider initialized for domain ${resolvedCfg.domain} (${resolvedCfg.region}).`,
        domain: resolvedCfg.domain,
        region: resolvedCfg.region,
      };
    } catch (err) {
      const sanitizedMsg = sanitizeLogMessage(err?.message || "Resend init failed");
      emailLogger.error(EMAIL_PROVIDERS.RESEND, "Resend initialization failed", err);
      return {
        connected: false,
        provider: EMAIL_PROVIDERS.RESEND,
        message: `Resend initialization failed: ${sanitizedMsg}`,
        error: sanitizedMsg,
        errorCode: err?.code || "RESEND_INIT_FAILED",
      };
    }
  };

  const sendEmail = async ({
    to,
    cc,
    bcc,
    subject,
    html,
    text,
    fromName,
    replyTo,
    idempotencyKey,
    attachments,
  }) => {
    const check = validateConfiguration();
    if (!check.valid) {
      emailLogger.error(EMAIL_PROVIDERS.RESEND, check.error, {
        code: check.errorCode,
      });
      return {
        success: false,
        provider: EMAIL_PROVIDERS.RESEND,
        messageId: null,
        error: check.error,
        errorCode: check.errorCode,
      };
    }

    const client = getClient();
    const safeFromName = sanitizeDisplayName(
      fromName || resolvedCfg.fromName,
      DEFAULT_RESEND_CONFIG.FROM_NAME,
    );
    const from = `${safeFromName} <${check.fromEmail}>`;

    const effectiveReplyTo = replyTo || resolvedCfg.replyTo || undefined;
    const recipients = Array.isArray(to) ? to : [to];

    const payload = {
      from,
      to: recipients,
      ...(cc ? { cc: Array.isArray(cc) ? cc : [cc] } : {}),
      ...(bcc ? { bcc: Array.isArray(bcc) ? bcc : [bcc] } : {}),
      subject,
      ...(html ? { html } : {}),
      ...(text ? { text } : {}),
      ...(effectiveReplyTo ? { replyTo: effectiveReplyTo } : {}),
      ...(Array.isArray(attachments) && attachments.length > 0 ? { attachments } : {}),
    };

    const requestOptions = idempotencyKey ? { idempotencyKey } : undefined;

    try {
      const response = requestOptions
        ? await client.emails.send(payload, requestOptions)
        : await client.emails.send(payload);

      if (response?.error) {
        const errMsg = sanitizeLogMessage(
          response.error.message || "Resend API rejected email request",
        );
        const errCode =
          response.error.name ||
          (response.error.statusCode
            ? `RESEND_${response.error.statusCode}`
            : "RESEND_API_ERROR");

        emailLogger.error(
          EMAIL_PROVIDERS.RESEND,
          `Delivery failed to ${recipients.join(", ")}: ${errMsg}`,
          { code: errCode, statusCode: response.error.statusCode },
        );

        return {
          success: false,
          provider: EMAIL_PROVIDERS.RESEND,
          messageId: null,
          error: errMsg,
          errorCode: errCode,
        };
      }

      return {
        success: true,
        provider: EMAIL_PROVIDERS.RESEND,
        messageId: response?.data?.id || null,
        error: null,
      };
    } catch (error) {
      const maskedMessage = sanitizeLogMessage(
        error?.message || "Resend API request failed",
      );
      const errCode = error?.name || error?.code || "RESEND_REQUEST_FAILED";

      emailLogger.error(
        EMAIL_PROVIDERS.RESEND,
        `Delivery failed to ${recipients.join(", ")}: ${maskedMessage}`,
        error,
      );

      return {
        success: false,
        provider: EMAIL_PROVIDERS.RESEND,
        messageId: null,
        error: maskedMessage,
        errorCode: errCode,
      };
    }
  };

  return {
    name: EMAIL_PROVIDERS.RESEND,
    verifyConnection,
    sendEmail,
  };
};

export default createResendProvider;
