import { getEmailConfig } from "../../config/email.config.js";
import { BRAND } from "../../constants/branding.js";
import { createEmailProvider } from "./email.provider.factory.js";
import { htmlToPlainText } from "./templates/base.template.js";
import { validateEmailPayload } from "./utils/email-validator.js";
import { emailLogger } from "./utils/email-logger.js";

/**
 * Create an isolated email service instance (useful for testing or custom env).
 *
 * @param {object} [options]
 * @param {NodeJS.ProcessEnv|Record<string, string|undefined>} [options.env]
 * @param {ReturnType<typeof getEmailConfig>} [options.config]
 * @param {import("nodemailer").Transporter} [options.gmailTransporter]
 * @param {object} [options.resendClient]
 * @param {object} [options.provider]
 */
export const createEmailService = ({
  env = process.env,
  config: configOverride,
  gmailTransporter,
  resendClient,
  provider: providerOverride,
} = {}) => {
  const activeProvider =
    providerOverride ||
    createEmailProvider({
      env,
      config: configOverride,
      gmailTransporter,
      resendClient,
    });

  const verifyTransporter = async () => {
    return activeProvider.verifyConnection();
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
  } = {}) => {
    const validation = validateEmailPayload({
      to,
      cc,
      bcc,
      subject,
      html,
      text,
      replyTo,
    });

    if (!validation.valid) {
      emailLogger.error(activeProvider.name, validation.error);
      return {
        success: false,
        provider: activeProvider.name,
        messageId: null,
        error: validation.error,
        errorCode: "INVALID_EMAIL_PAYLOAD",
      };
    }

    const { normalized } = validation;
    const plainTextFallback =
      normalized.text ||
      (normalized.html ? htmlToPlainText(normalized.html) : undefined);

    return activeProvider.sendEmail({
      to: normalized.to,
      cc: normalized.cc,
      bcc: normalized.bcc,
      subject: normalized.subject,
      html: normalized.html,
      text: plainTextFallback,
      fromName:
        fromName ||
        (activeProvider.name === "gmail" ? BRAND.PRODUCT_NAME : undefined),
      replyTo: normalized.replyTo,
      idempotencyKey,
      attachments,
    });
  };

  return {
    providerName: activeProvider.name,
    provider: activeProvider,
    transporter: activeProvider.transporter || null,
    verifyTransporter,
    verifyEmailConnection: verifyTransporter,
    sendEmail,
  };
};

let cachedProvider = createEmailProvider();
let cachedEmailService = createEmailService({ provider: cachedProvider });

const getServiceForCurrentEnv = () => {
  const currentCfg = getEmailConfig();
  if (currentCfg.provider !== cachedProvider.name) {
    cachedProvider = createEmailProvider({ config: currentCfg });
    cachedEmailService = createEmailService({ provider: cachedProvider });
  }
  return cachedEmailService;
};

export const transporter = cachedProvider.transporter || null;

export const verifyTransporter = async () => {
  return getServiceForCurrentEnv().verifyTransporter();
};

export const verifyEmailConnection = verifyTransporter;

export const sendEmail = async (options) => {
  return getServiceForCurrentEnv().sendEmail(options);
};

export default {
  transporter,
  verifyTransporter,
  verifyEmailConnection,
  sendEmail,
  createEmailService,
};
