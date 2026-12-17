import nodemailer from "nodemailer";
import appConfig from "../../../config/config.js";
import { EMAIL_PROVIDERS, getEmailConfig } from "../../../config/email.config.js";
import { BRAND } from "../../../constants/branding.js";
import { sanitizeDisplayName } from "../utils/email-validator.js";
import { emailLogger, sanitizeLogMessage } from "../utils/email-logger.js";

export const buildSmtpTransportOptions = (gmailCfg) => {
  const options = {
    host: gmailCfg.host || "smtp.gmail.com",
    port: Number(gmailCfg.port) || 587,
    secure: Boolean(gmailCfg.secure),
    connectionTimeout: gmailCfg.connectionTimeout || 10000,
    greetingTimeout: gmailCfg.greetingTimeout || 5000,
    socketTimeout: gmailCfg.socketTimeout || 15000,
  };

  if (gmailCfg.user && gmailCfg.pass) {
    options.auth = {
      user: gmailCfg.user,
      pass: gmailCfg.pass,
    };
  }

  return options;
};

const resolveSenderEmail = (gmailCfg, useAppConfigFallback) => {
  if (useAppConfigFallback) {
    return String(appConfig.SMTP_EMAIL || "").trim();
  }
  return String(gmailCfg.fromEmail || gmailCfg.user || "").trim();
};

export const createGmailProvider = ({
  gmailConfig,
  transporter: transporterOverride,
} = {}) => {
  const useAppConfigFallback = !gmailConfig;
  const resolvedCfg = gmailConfig || getEmailConfig().gmail;
  const transporter =
    transporterOverride ||
    nodemailer.createTransport(buildSmtpTransportOptions(resolvedCfg));

  const verifyConnection = async () => {
    const senderEmail = resolveSenderEmail(resolvedCfg, useAppConfigFallback);
    if (!senderEmail) {
      return {
        connected: false,
        provider: EMAIL_PROVIDERS.GMAIL,
        message:
          "SMTP user credentials (SMTP_USER / SMTP_EMAIL) not configured. Email sending is dormant.",
      };
    }

    try {
      await transporter.verify();
      return {
        connected: true,
        provider: EMAIL_PROVIDERS.GMAIL,
        message: "SMTP server connection verified successfully.",
      };
    } catch (err) {
      const sanitizedMsg = sanitizeLogMessage(err?.message || "", {
        maskEmails: true,
      });
      emailLogger.warn(EMAIL_PROVIDERS.GMAIL, "SMTP connection check failed", {
        errorCode: err?.code || "SMTP_VERIFY_FAILED",
      });
      return {
        connected: false,
        provider: EMAIL_PROVIDERS.GMAIL,
        message: `SMTP connection failed: ${sanitizedMsg}`,
        error: sanitizedMsg,
        errorCode: err?.code || null,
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
    fromName = BRAND.PRODUCT_NAME,
    replyTo,
    attachments,
  }) => {
    const senderEmail = resolveSenderEmail(resolvedCfg, useAppConfigFallback);
    if (!senderEmail) {
      const errorMsg = "Sender email (SMTP_EMAIL / SMTP_USER) is not configured.";
      emailLogger.error(EMAIL_PROVIDERS.GMAIL, errorMsg);
      return {
        success: false,
        provider: EMAIL_PROVIDERS.GMAIL,
        messageId: null,
        error: errorMsg,
        errorCode: "MISSING_CREDENTIALS",
      };
    }

    const safeFromName = sanitizeDisplayName(
      fromName,
      resolvedCfg.fromName || BRAND.PRODUCT_NAME,
    );
    const from = `"${safeFromName}" <${senderEmail}>`;

    try {
      const info = await transporter.sendMail({
        from,
        to,
        ...(cc ? { cc } : {}),
        ...(bcc ? { bcc } : {}),
        subject,
        ...(html ? { html } : {}),
        ...(text ? { text } : {}),
        ...(replyTo ? { replyTo } : {}),
        ...(Array.isArray(attachments) && attachments.length > 0 ? { attachments } : {}),
      });

      return {
        success: true,
        provider: EMAIL_PROVIDERS.GMAIL,
        messageId: info?.messageId || null,
        error: null,
      };
    } catch (error) {
      const maskedMessage = sanitizeLogMessage(error?.message || "SMTP send error");
      emailLogger.error(
        EMAIL_PROVIDERS.GMAIL,
        `Delivery failed to ${Array.isArray(to) ? to.join(", ") : to}: ${maskedMessage}`,
        error,
      );
      return {
        success: false,
        provider: EMAIL_PROVIDERS.GMAIL,
        messageId: null,
        error: maskedMessage,
        errorCode: error?.code || "SMTP_SEND_FAILED",
      };
    }
  };

  return {
    name: EMAIL_PROVIDERS.GMAIL,
    transporter,
    verifyConnection,
    sendEmail,
  };
};

export default createGmailProvider;
