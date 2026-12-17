import { BRAND } from "../../../constants/branding.js";
import {
  BRAND_COLORS,
  DEFAULT_LOGO_URL,
  escapeHtml,
  htmlToPlainText,
  renderBaseEmailTemplate,
  renderChangesDiffTable,
  renderFallbackLinkBox,
  renderKeyValueCard,
  renderPrimaryButton,
  sanitizeUrl,
} from "./base.template.js";

const formatExpiryLabel = (expiresHours) => {
  const hours = Number(expiresHours);
  if (!Number.isFinite(hours) || hours <= 0) return "48 hours";
  if (hours >= 24 && hours % 24 === 0) {
    const days = hours / 24;
    return `${days} ${days === 1 ? "Day" : "Days"} (${hours} hours)`;
  }
  return `${hours} hours`;
};

export const invitationTemplate = ({
  invitationId,
  name,
  email,
  jobTitle,
  department,
  jobProfile,
  role,
  workspaceName,
  invitationUrl,
  declineUrl,
  companyName = BRAND.PRODUCT_NAME,
  logoUrl = DEFAULT_LOGO_URL,
  expiresHours = 48,
}) => {
  const safeName = escapeHtml(name || "Colleague");
  const safeEmail = email ? escapeHtml(email) : "";
  const safeJobTitle = escapeHtml(jobTitle || "Not specified");
  const safeDepartment = escapeHtml(department || "Not specified");
  const safeJobProfile = jobProfile ? escapeHtml(jobProfile) : "";
  const safeRole = escapeHtml(
    role ? role.charAt(0).toUpperCase() + role.slice(1) : "Member",
  );
  const safeWorkspace = escapeHtml(
    workspaceName ||
      (department
        ? `${BRAND.PRODUCT_NAME} Workspace (${department})`
        : `${BRAND.PRODUCT_NAME} Workspace`),
  );
  const safeInvitationId = escapeHtml(invitationId || "INV-PENDING");
  const safeExpiryLabel = escapeHtml(formatExpiryLabel(expiresHours));
  const safeAcceptUrl = sanitizeUrl(invitationUrl, "#");
  const safeDeclineUrl = sanitizeUrl(
    declineUrl ||
      (typeof invitationUrl === "string"
        ? invitationUrl.replace("/accept-invitation", "/decline-invitation")
        : "#"),
    "#",
  );
  const safeLogoUrl = sanitizeUrl(
    logoUrl || DEFAULT_LOGO_URL,
    DEFAULT_LOGO_URL,
  );
  const year = new Date().getFullYear();

  const detailRow = (label, valueHtml) => `
    <tr>
      <td style="padding: 7px 0; font-size: 13px; color: #475569; font-weight: 500; width: 120px; vertical-align: middle;">${escapeHtml(label)}</td>
      <td style="padding: 7px 10px; font-size: 13px; color: #94a3b8; width: 20px; text-align: center; vertical-align: middle;">&rarr;</td>
      <td style="padding: 7px 0; font-size: 13px; color: #0f172a; font-weight: 500; vertical-align: middle;">${valueHtml}</td>
    </tr>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Invitation to ${escapeHtml(companyName || BRAND.PRODUCT_NAME)}</title>
  <style>
    @media only screen and (max-width: 560px) {
      .zyra-header-cell { display: block !important; width: 100% !important; text-align: left !important; }
      .zyra-header-right { margin-top: 10px !important; text-align: left !important; }
      .zyra-btn-cell { display: block !important; width: 100% !important; padding: 5px 0 !important; }
      .zyra-btn-link { display: block !important; width: 100% !important; box-sizing: border-box !important; text-align: center !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: #eef4ff; font-family: 'Plus Jakarta Sans', 'Roboto', -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif; color: #0f172a; line-height: 1.55;">
  <div style="display: none; max-height: 0; overflow: hidden; opacity: 0; mso-hide: all;" data-preheader="true">
    ${safeName}, you're invited to join ${escapeHtml(BRAND.PRODUCT_NAME)} Workspace (${safeRole}).
  </div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color: #eef4ff; padding: 32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width: 600px; background-color: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; box-shadow: 0 12px 32px -8px rgba(15, 23, 42, 0.08); overflow: hidden; border-collapse: separate;">
          <!-- Header -->
          <tr>
            <td style="padding: 20px 28px; border-bottom: 1px solid #f1f5f9;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td class="zyra-header-cell" style="vertical-align: middle; text-align: left;">
                    <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                      <tr>
                        <td style="vertical-align: middle; padding-right: 10px;">
                          <img src="${safeLogoUrl}" alt="${escapeHtml(BRAND.COMPANY_NAME)} Logo" width="36" height="36" style="display: block; border-radius: 8px; object-fit: contain;" />
                        </td>
                        <td style="vertical-align: middle;">
                          <div style="font-size: 16px; font-weight: 700; color: #0f172a; line-height: 1.2;">${escapeHtml(BRAND.COMPANY_NAME)}</div>
                          <div style="font-size: 11px; font-weight: 500; color: #2563eb; line-height: 1.3;">Agentic AI for CloudOps</div>
                        </td>
                      </tr>
                    </table>
                  </td>
                  <td class="zyra-header-cell zyra-header-right" style="vertical-align: middle; text-align: right;">
                    <div style="font-size: 12.5px; font-weight: 700; color: #0f172a; line-height: 1.3;">${safeInvitationId}</div>
                    <div style="font-size: 11px; color: #64748b; line-height: 1.4;">Pending Acceptance &bull; Link Expires in ${safeExpiryLabel}</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Hero Section -->
          <tr>
            <td style="padding: 32px 28px 24px 28px; text-align: center;">
              <h1 style="margin: 0 0 6px 0; font-size: 26px; font-weight: 800; color: #0f172a; letter-spacing: -0.4px; line-height: 1.2;">${safeName}</h1>
              <p style="margin: 0 0 4px 0; font-size: 15px; color: #475569; font-weight: 500;">Welcome to your new workspace!</p>
              <h2 style="margin: 0 0 10px 0; font-size: 21px; font-weight: 800; color: #0f172a; letter-spacing: -0.3px;">${escapeHtml(BRAND.PRODUCT_NAME)} Workspace</h2>
              <p style="margin: 0 auto 18px auto; max-width: 440px; font-size: 13.5px; color: #475569; line-height: 1.55;">
                Collaborate on ${escapeHtml(BRAND.COMPANY_NAME)}&apos;s unified workspace for project management, task tracking, and team communication.
              </p>

              <div style="margin: 0 0 24px 0;">
                <span style="display: inline-block; padding: 5px 14px; border-radius: 9999px; background-color: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe; font-size: 12px; font-weight: 600;">
                  Active Workspace
                </span>
              </div>

              <!-- Action Buttons -->
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center" style="margin: 0 auto;">
                <tr>
                  <td class="zyra-btn-cell" style="padding: 0 6px;">
                    <a href="${safeAcceptUrl}" target="_blank" rel="noopener noreferrer" class="zyra-btn-link" style="display: inline-block; background-color: #1a73e8; color: #ffffff; text-decoration: none; padding: 12px 24px; border-radius: 8px; font-size: 14px; font-weight: 700;">
                      Accept Invitation &rarr;
                    </a>
                  </td>
                  <td class="zyra-btn-cell" style="padding: 0 6px;">
                    <a href="${safeDeclineUrl}" target="_blank" rel="noopener noreferrer" class="zyra-btn-link" style="display: inline-block; background-color: #ffffff; color: #0f172a; text-decoration: none; padding: 11px 24px; border-radius: 8px; font-size: 14px; font-weight: 600; border: 1px solid #cbd5e1;">
                      Decline Invitation
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Invitation Details Card -->
          <tr>
            <td style="padding: 0 28px 28px 28px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px;">
                <tr>
                  <td style="padding: 18px 22px;">
                    <div style="font-size: 12px; font-weight: 700; color: #334155; letter-spacing: 0.05em; text-transform: uppercase; margin-bottom: 12px;">
                      INVITATION DETAILS
                    </div>
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                      ${detailRow("Full Name", safeName)}
                      ${safeEmail ? detailRow("Invited Email", `<span style="color: #0f172a;">${safeEmail}</span>`) : ""}
                      ${detailRow(
                        "System Role",
                        `<span style="display: inline-block; padding: 2px 10px; border-radius: 9999px; background-color: #eff6ff; color: #2563eb; border: 1px solid #bfdbfe; font-size: 12px; font-weight: 600;">${safeRole}</span>`,
                      )}
                      ${detailRow("Department", safeDepartment)}
                      ${detailRow("Job Title", safeJobTitle)}
                      ${safeJobProfile ? detailRow("Job Profile", safeJobProfile) : ""}
                      ${detailRow("Workspace", safeWorkspace)}
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding: 18px 28px; background-color: #f8fafc; border-top: 1px solid #f1f5f9; text-align: center;">
              <p style="margin: 0 0 6px 0; font-size: 12px; color: #64748b;">
                This is a verified secure invitation from ${escapeHtml(BRAND.COMPANY_NAME)}. Need help? Contact
                <a href="mailto:${escapeHtml(BRAND.SUPPORT_EMAIL)}" style="color: #2563eb; text-decoration: none; font-weight: 500;">${escapeHtml(BRAND.SUPPORT_EMAIL)}</a>
              </p>
              <p style="margin: 0; font-size: 11px; color: #94a3b8;">
                &copy; ${year} ${escapeHtml(BRAND.COPYRIGHT_OWNER)} Inc. All rights reserved. ${escapeHtml(BRAND.PRODUCT_NAME)} is a product by ${escapeHtml(BRAND.COMPANY_NAME)}.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
};

export const invitationAcceptedTemplate = ({ name, dashboardUrl }) => {
  const safeName = escapeHtml(name || "there");

  const bodyHtml = `
    <p style="margin: 0 0 14px 0; font-size: 15px; color: ${BRAND_COLORS.ink};">Welcome to <strong>${escapeHtml(BRAND.PRODUCT_NAME)}</strong>, <strong>${safeName}</strong>!</p>
    <div style="margin: 0 0 18px 0; padding: 14px 16px; background-color: ${BRAND_COLORS.successBg}; border: 1px solid ${BRAND_COLORS.successBorder}; border-radius: 8px; font-size: 13.5px; color: #065f46;">
      Your invitation has been accepted and your workspace account is now <strong>ACTIVE</strong>.
    </div>
    <p style="margin: 0 0 20px 0; font-size: 14px; color: ${BRAND_COLORS.body};">
      You can now access your projects, tasks, and collaborate with your team right away:
    </p>
    ${renderPrimaryButton({ href: dashboardUrl, label: "Go to Dashboard" })}
  `;

  return renderBaseEmailTemplate({
    title: "Invitation Accepted",
    subtitle: `Your ${BRAND.PRODUCT_NAME} workspace is ready`,
    preheader: `Your ${BRAND.PRODUCT_NAME} account is active and ready to use.`,
    badge: { label: "Active", tone: "success" },
    bodyHtml,
    footerNote:
      "If you have any questions, please reach out to your team administrator.",
    isAuth: false,
  });
};

export const accountApprovedTemplate = ({
  name,
  loginUrl,
  context = "account",
}) => {
  const actionText =
    context === "invitation"
      ? "An administrator has approved and accepted your invitation."
      : "An administrator has approved and activated your account.";

  const bodyHtml = `
    <p style="margin: 0 0 14px 0; font-size: 15px; color: ${BRAND_COLORS.ink};">Welcome to <strong>${escapeHtml(BRAND.PRODUCT_NAME)}</strong>, <strong>${escapeHtml(name || "there")}</strong>!</p>
    <p style="margin: 0 0 16px 0; font-size: 14px; color: ${BRAND_COLORS.body};">${actionText}</p>
    <div style="margin: 0 0 18px 0; padding: 14px 16px; background-color: ${BRAND_COLORS.successBg}; border: 1px solid ${BRAND_COLORS.successBorder}; border-radius: 8px; font-size: 13.5px; color: #065f46;">
      Account Status: <strong>ACTIVE (Approved)</strong>
    </div>
    <p style="margin: 0 0 20px 0; font-size: 14px; color: ${BRAND_COLORS.body};">
      You can now sign in using your registered credentials or Google Sign-In:
    </p>
    ${renderPrimaryButton({ href: loginUrl, label: "Log In to Your Account" })}
  `;

  return renderBaseEmailTemplate({
    title: "Account Approved",
    subtitle: `Your ${BRAND.PRODUCT_NAME} access is active`,
    preheader: `Your ${BRAND.PRODUCT_NAME} account has been approved by an administrator.`,
    badge: { label: "Approved", tone: "success" },
    bodyHtml,
    footerNote:
      "If you have any questions, please reach out to your team administrator.",
    isAuth: false,
  });
};

export const accountRevokedTemplate = ({
  name,
  clientBaseUrl,
  context = "invitation",
}) => {
  const detailText =
    context === "user_deleted"
      ? `Your account and associated invitation on <strong>${escapeHtml(BRAND.PRODUCT_NAME)}</strong> have been <strong>revoked</strong> and removed by an administrator.`
      : `Your pending invitation to join <strong>${escapeHtml(BRAND.PRODUCT_NAME)}</strong> has been <strong>revoked</strong> by an administrator.`;

  const bodyHtml = `
    <p style="margin: 0 0 14px 0; font-size: 15px; color: ${BRAND_COLORS.ink};">Hello <strong>${escapeHtml(name || "there")}</strong>,</p>
    <div style="margin: 0 0 18px 0; padding: 14px 16px; background-color: ${BRAND_COLORS.surfaceSubtle}; border: 1px solid ${BRAND_COLORS.borderDefault}; border-radius: 8px; font-size: 14px; color: ${BRAND_COLORS.body};">
      ${detailText}
    </div>
    <p style="margin: 0 0 20px 0; font-size: 13.5px; color: ${BRAND_COLORS.muted};">
      If you have any questions or believe this was done in error, please contact your organization administrator.
    </p>
    ${renderPrimaryButton({
      href: clientBaseUrl,
      label: "Visit Workspace",
      variant: "neutral",
    })}
  `;

  return renderBaseEmailTemplate({
    title: "Access Update",
    subtitle: `${BRAND.PRODUCT_NAME} Administration`,
    preheader: `Your ${BRAND.PRODUCT_NAME} access or invitation has been updated.`,
    badge: { label: "Access Revoked", tone: "neutral" },
    bodyHtml,
    isAuth: false,
  });
};

export const accountDeactivatedTemplate = ({ name, clientBaseUrl }) => {
  const bodyHtml = `
    <p style="margin: 0 0 14px 0; font-size: 15px; color: ${BRAND_COLORS.ink};">Hello <strong>${escapeHtml(name || "there")}</strong>,</p>
    <div style="margin: 0 0 18px 0; padding: 14px 16px; background-color: ${BRAND_COLORS.dangerBg}; border: 1px solid ${BRAND_COLORS.dangerBorder}; border-radius: 8px; font-size: 13.5px; color: #9f1239;">
      Your account status on <strong>${escapeHtml(BRAND.PRODUCT_NAME)}</strong> has been changed to <strong>DEACTIVATED</strong> by an administrator.
    </div>
    <p style="margin: 0 0 20px 0; font-size: 14px; color: ${BRAND_COLORS.body};">
      Your workspace access has been temporarily suspended. Contact your administrator if you need access restored.
    </p>
    ${renderPrimaryButton({
      href: clientBaseUrl,
      label: "Visit Workspace",
      variant: "neutral",
    })}
  `;

  return renderBaseEmailTemplate({
    title: "Account Deactivated",
    subtitle: `${BRAND.PRODUCT_NAME} Workspace Notice`,
    preheader: `Your ${BRAND.PRODUCT_NAME} account has been deactivated.`,
    badge: { label: "Deactivated", tone: "danger" },
    bodyHtml,
    footerNote:
      "If you believe this was done in error, please contact your organization administrator.",
    isAuth: false,
  });
};

export const roleUpdatedTemplate = ({ name, role, clientBaseUrl }) => {
  const safeRole = escapeHtml(String(role || "Member").toUpperCase());

  const bodyHtml = `
    <p style="margin: 0 0 14px 0; font-size: 15px; color: ${BRAND_COLORS.ink};">Hello <strong>${escapeHtml(name || "there")}</strong>,</p>
    <p style="margin: 0 0 16px 0; font-size: 14px; color: ${BRAND_COLORS.body};">
      Your workspace role on <strong>${escapeHtml(BRAND.PRODUCT_NAME)}</strong> has been updated by an administrator.
    </p>
    ${renderKeyValueCard({
      heading: "Updated Permissions",
      rows: [
        {
          label: "New Role",
          value: `<span style="display: inline-block; padding: 3px 10px; border-radius: 9999px; background-color: ${BRAND_COLORS.primaryLight}; color: ${BRAND_COLORS.primary}; border: 1px solid ${BRAND_COLORS.primaryBorder}; font-size: 12px; font-weight: 700;">${safeRole}</span>`,
          isHtml: true,
        },
        { label: "Effective", value: "Immediately" },
      ],
    })}
    ${renderPrimaryButton({ href: clientBaseUrl, label: "Open Workspace" })}
  `;

  return renderBaseEmailTemplate({
    title: "Role Updated",
    subtitle: `Permissions updated on ${BRAND.PRODUCT_NAME}`,
    preheader: `Your ${BRAND.PRODUCT_NAME} role was updated to ${role}.`,
    badge: { label: "Permissions", tone: "primary" },
    bodyHtml,
    footerNote:
      "If you have any questions, please contact your team administrator.",
    isAuth: false,
  });
};

export const accountDetailsUpdatedTemplate = ({
  name,
  changes = [],
  clientBaseUrl,
}) => {
  const mappedRows = changes.map((c) => ({
    label: c.label,
    previous: c.oldValue,
    current: c.newValue,
  }));

  const bodyHtml = `
    <p style="margin: 0 0 14px 0; font-size: 15px; color: ${BRAND_COLORS.ink};">Hello <strong>${escapeHtml(name || "there")}</strong>,</p>
    <p style="margin: 0 0 18px 0; font-size: 14px; color: ${BRAND_COLORS.body};">
      An administrator has updated your profile details, role permissions, or department assignment on <strong>${escapeHtml(BRAND.PRODUCT_NAME)}</strong>.
    </p>
    ${renderChangesDiffTable({
      attributeHeader: "Attribute",
      rows: mappedRows,
      emptyMessage: "No profile attribute changes recorded.",
    })}
    ${renderPrimaryButton({ href: clientBaseUrl, label: "Open Workspace" })}
  `;

  return renderBaseEmailTemplate({
    title: "Account Details Updated",
    subtitle: `${BRAND.PRODUCT_NAME} Profile Changes`,
    preheader: `An administrator updated your ${BRAND.PRODUCT_NAME} profile details.`,
    badge: { label: "Profile Update", tone: "primary" },
    bodyHtml,
    footerNote:
      "If you did not authorize or expect these modifications, please contact your organization administrator immediately.",
    isAuth: false,
  });
};

export const buildUserInvitationEmail = (options) => {
  const html = invitationTemplate(options);
  const acceptUrl = options?.invitationUrl
    ? `\n\nAccept Invitation: ${options.invitationUrl}`
    : "";
  const declineUrl = options?.declineUrl
    ? `\nDecline Invitation: ${options.declineUrl}`
    : "";
  return {
    subject: `You're invited to join ${BRAND.PRODUCT_NAME}!`,
    html,
    text: `${htmlToPlainText(html)}${acceptUrl}${declineUrl}`.trim(),
  };
};

export default invitationTemplate;
