import { BRAND } from "../../../constants/branding.js";
import {
  BRAND_COLORS,
  buildEmailPayload,
  escapeHtml,
  renderBaseEmailTemplate,
  renderButtonGroup,
  renderFallbackLinkBox,
  renderStatusCallout,
} from "./base.template.js";

export const forgotPasswordTemplate = ({
  name,
  resetUrl,
  expiresMinutes = 15,
}) => {
  const safeName = escapeHtml(name || "User");
  const safeMinutes = escapeHtml(expiresMinutes);

  const bodyHtml = `
    <p style="margin: 0 0 12px 0; font-size: 15px; color: ${BRAND_COLORS.ink};">Hello, <strong>${safeName}</strong>,</p>
    <p style="margin: 0 0 18px 0; font-size: 14px; color: ${BRAND_COLORS.body}; line-height: 1.6;">
      We received a request to reset the password for your <strong>${escapeHtml(BRAND.COMPANY_NAME)}</strong> account. Use the button below to choose a new password.
    </p>
    ${renderStatusCallout({
      tone: "warning",
      title: "Security Notice",
      message: `This link expires in <strong>${safeMinutes} minutes</strong> and can only be used once.`,
    })}
    ${renderButtonGroup({
      buttons: [{ href: resetUrl, label: "Reset Password", variant: "primary" }],
    })}
    ${renderFallbackLinkBox({ url: resetUrl })}
    <p style="margin: 18px 0 0 0; font-size: 12.5px; color: ${BRAND_COLORS.muted}; line-height: 1.5;">
      If you didn&apos;t request a password reset, you can safely ignore this email. Your password will remain unchanged.
    </p>
  `;

  return renderBaseEmailTemplate({
    title: "Reset your password",
    subtitle: `Secure access to your ${BRAND.PRODUCT_NAME} workspace`,
    eyebrow: BRAND.COMPANY_NAME,
    preheader: `Reset your ${BRAND.PRODUCT_NAME} password within ${expiresMinutes} minutes.`,
    badge: { label: "Security", tone: "warning" },
    bodyHtml,
    footerNote: "If you didn't request a password reset, you can safely ignore this email. Your password will remain unchanged.",
    isAuth: true,
  });
};

export const buildPasswordResetEmail = (options) => {
  const html = forgotPasswordTemplate(options);
  return buildEmailPayload({
    subject: `Password Reset Request - ${BRAND.COMPANY_NAME}`,
    html,
    fallbackLinks: [{ label: "Reset Password", url: options?.resetUrl }],
  });
};

export default forgotPasswordTemplate;
