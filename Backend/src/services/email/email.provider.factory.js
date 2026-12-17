import {
  EMAIL_PROVIDERS,
  getEmailConfig,
} from "../../config/email.config.js";
import { createGmailProvider } from "./providers/gmail.provider.js";
import { createResendProvider } from "./providers/resend.provider.js";

/**
 * Determine active email provider strictly from NODE_ENV:
 * - production -> resend
 * - all non-production environments -> gmail
 *
 * @param {NodeJS.ProcessEnv|Record<string, string|undefined>} [env=process.env]
 * @returns {"gmail"|"resend"}
 */
export const getActiveProviderName = (env = process.env) => {
  return getEmailConfig(env).provider;
};

/**
 * Create the active email provider instance for the current environment.
 * Never falls back between Gmail and Resend.
 *
 * @param {object} [options]
 * @param {NodeJS.ProcessEnv|Record<string, string|undefined>} [options.env]
 * @param {ReturnType<typeof getEmailConfig>} [options.config]
 * @param {import("nodemailer").Transporter} [options.gmailTransporter]
 * @param {object} [options.resendClient]
 */
export const createEmailProvider = ({
  env = process.env,
  config: configOverride,
  gmailTransporter,
  resendClient,
} = {}) => {
  const cfg = configOverride || getEmailConfig(env);

  if (cfg.provider === EMAIL_PROVIDERS.RESEND) {
    return createResendProvider({
      resendConfig: cfg.resend,
      client: resendClient,
    });
  }

  // Only pass gmailConfig when an explicit env/configOverride was supplied;
  // otherwise let gmail.provider honor appConfig overrides for legacy test compatibility.
  const hasExplicitConfig = Boolean(configOverride) || env !== process.env;
  return createGmailProvider({
    gmailConfig: hasExplicitConfig ? cfg.gmail : undefined,
    transporter: gmailTransporter,
  });
};

export default {
  getActiveProviderName,
  createEmailProvider,
};
