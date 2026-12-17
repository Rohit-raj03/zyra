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

/**
 * Email verification template (HTML + plain-text fallback).
 */
export const verificationTemplate = ({
  name,
  verificationUrl,
  expiresHours = 24,
}) => {
  const safeName = escapeHtml(name || "there");
  const safeExpiry = escapeHtml(expiresHours);

  const bodyHtml = `
    <p style="margin: 0 0 12px 0; font-size: 15px; color: ${BRAND_COLORS.ink};">Hello, <strong>${safeName}</strong>,</p>
    <p style="margin: 0 0 18px 0; font-size: 14px; color: ${BRAND_COLORS.body}; line-height: 1.6;">
      Please verify your email address to activate your <strong>${escapeHtml(BRAND.PRODUCT_NAME)}</strong> account.
    </p>
    ${renderStatusCallout({
      tone: "primary",
      title: "Verification Expiry",
      message: `This verification link expires in <strong>${safeExpiry} hours</strong>.`,
    })}
    ${renderButtonGroup({
      buttons: [{ href: verificationUrl, label: "Verify Email Address", variant: "primary" }],
    })}
    ${renderFallbackLinkBox({ url: verificationUrl })}
  `;

  return renderBaseEmailTemplate({
    title: "Verify Your Email Address",
    subtitle: `Confirm your email for ${BRAND.PRODUCT_NAME}`,
    eyebrow: BRAND.COMPANY_NAME,
    preheader: `Verify your email address for ${BRAND.PRODUCT_NAME} within ${expiresHours} hours.`,
    badge: { label: "Verification", tone: "primary" },
    bodyHtml,
    footerNote: "If you did not create an account, you can safely ignore this email.",
    isAuth: true,
  });
};

export const buildVerificationEmail = (options) => {
  const html = verificationTemplate(options);
  return buildEmailPayload({
    subject: `Verify your email address - ${BRAND.PRODUCT_NAME}`,
    html,
    fallbackLinks: [{ label: "Verify Email", url: options?.verificationUrl }],
  });
};

export default verificationTemplate;
