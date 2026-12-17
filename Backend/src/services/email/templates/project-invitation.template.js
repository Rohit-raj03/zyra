import { BRAND } from "../../../constants/branding.js";
import {
  BRAND_COLORS,
  buildEmailPayload,
  escapeHtml,
  renderBaseEmailTemplate,
  renderButtonGroup,
  renderDetailCard,
  renderFallbackLinkBox,
  renderPillBadge,
} from "./base.template.js";

export const projectInvitationTemplate = ({
  name,
  projectName,
  inviterName,
  role = "Contributor",
  projectUrl,
}) => {
  const safeName = escapeHtml(name || "there");
  const safeProject = escapeHtml(projectName || "a project");
  const safeInviter = escapeHtml(inviterName || "A team administrator");

  const bodyHtml = `
    <p style="margin: 0 0 14px 0; font-size: 15px; color: ${BRAND_COLORS.ink};">Hello <strong>${safeName}</strong>,</p>
    <p style="margin: 0 0 18px 0; font-size: 14px; color: ${BRAND_COLORS.body};">
      <strong>${safeInviter}</strong> has invited you to collaborate on <strong>${safeProject}</strong> in <strong>${escapeHtml(BRAND.PRODUCT_NAME)}</strong>.
    </p>
    ${renderDetailCard({
      heading: "Project Invitation Details",
      rows: [
        { label: "Project", value: projectName || "Untitled Project", bold: true },
        { label: "Assigned Role", value: renderPillBadge({ label: role, tone: "primary" }), isHtml: true },
        { label: "Invited By", value: inviterName || "A team administrator" },
      ],
    })}
    ${renderButtonGroup({
      buttons: [{ href: projectUrl, label: "Open Project", variant: "primary" }],
    })}
    ${renderFallbackLinkBox({ url: projectUrl })}
  `;

  return renderBaseEmailTemplate({
    title: "Project Invitation",
    subtitle: `Collaborate on ${projectName || BRAND.PRODUCT_NAME}`,
    preheader: `${inviterName || "A teammate"} added you to ${projectName || "a project"} as ${role}.`,
    badge: { label: "Project Invite", tone: "primary" },
    bodyHtml,
    footerNote: "If you were not expecting this project invitation, please contact your workspace administrator.",
    isAuth: false,
  });
};

export const buildProjectInvitationEmail = (options) => {
  const rawProjectName = options.projectName || "a project";
  const html = projectInvitationTemplate(options);
  return buildEmailPayload({
    subject: `You've been added to ${rawProjectName} on ${BRAND.PRODUCT_NAME}`,
    html,
    fallbackLinks: [{ label: "Open Project", url: options?.projectUrl }],
  });
};

export default projectInvitationTemplate;
