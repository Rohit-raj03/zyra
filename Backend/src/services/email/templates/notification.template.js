import { BRAND } from "../../../constants/branding.js";
import {
  BRAND_COLORS,
  buildEmailPayload,
  escapeHtml,
  renderBaseEmailTemplate,
  renderButtonGroup,
} from "./base.template.js";

/**
 * General workspace / task / system notification email template.
 */
export const notificationTemplate = ({
  name,
  title,
  message,
  actionUrl,
  actionLabel = "Open Workspace",
  category = "Notification",
}) => {
  const safeName = escapeHtml(name || "there");
  const safeMessage = escapeHtml(message || "");

  const bodyHtml = `
    <p style="margin: 0 0 14px 0; font-size: 15px; color: ${BRAND_COLORS.ink};">Hello <strong>${safeName}</strong>,</p>
    <p style="margin: 0 0 20px 0; font-size: 14px; color: ${BRAND_COLORS.body}; line-height: 1.6;">
      ${safeMessage}
    </p>
    ${
      actionUrl
        ? renderButtonGroup({
            buttons: [{ href: actionUrl, label: actionLabel, variant: "primary" }],
          })
        : ""
    }
  `;

  return renderBaseEmailTemplate({
    title: title || `${BRAND.PRODUCT_NAME} Notification`,
    subtitle: `${category} from ${BRAND.PRODUCT_NAME}`,
    preheader: message || title || `${BRAND.PRODUCT_NAME} Notification`,
    badge: { label: category, tone: "primary" },
    bodyHtml,
    isAuth: false,
  });
};

export const buildNotificationEmail = (options) => {
  const html = notificationTemplate(options);
  return buildEmailPayload({
    subject: options.subject || options.title || `${BRAND.PRODUCT_NAME} Notification`,
    html,
    fallbackLinks: options?.actionUrl
      ? [{ label: options.actionLabel || "Open Workspace", url: options.actionUrl }]
      : [],
  });
};

export default notificationTemplate;
