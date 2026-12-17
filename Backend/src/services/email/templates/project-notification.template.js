import { BRAND } from "../../../constants/branding.js";
import {
  BRAND_COLORS,
  escapeHtml,
  htmlToPlainText,
  renderBaseEmailTemplate,
  renderChangesDiffTable,
  renderKeyValueCard,
  renderPrimaryButton,
} from "./base.template.js";

const STATUS_CHIPS = {
  PLANNING: { label: "Planning", color: "#64748b", bg: "#f1f5f9", border: "#cbd5e1" },
  ACTIVE: { label: "Active", color: "#059669", bg: "#ecfdf5", border: "#a7f3d0" },
  IN_PROGRESS: { label: "In Progress", color: "#4361ee", bg: "#eef2ff", border: "#c7d2fe" },
  ON_HOLD: { label: "On Hold", color: "#d97706", bg: "#fffbeb", border: "#fde68a" },
  COMPLETED: { label: "Completed", color: "#059669", bg: "#ecfdf5", border: "#a7f3d0" },
  ARCHIVED: { label: "Archived", color: "#64748b", bg: "#f1f5f9", border: "#cbd5e1" },
};

const PRIORITY_CHIPS = {
  LOW: { label: "Low", color: "#64748b", bg: "#f1f5f9", border: "#cbd5e1" },
  MEDIUM: { label: "Medium", color: "#4361ee", bg: "#eef2ff", border: "#c7d2fe" },
  HIGH: { label: "High", color: "#d97706", bg: "#fffbeb", border: "#fde68a" },
  URGENT: { label: "Urgent", color: "#e11d48", bg: "#fff1f2", border: "#fecdd3" },
};

const normalizeChipKey = (value) =>
  String(value || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "_");

const chip = (map, value, fallbackKey) => {
  const entry = map[normalizeChipKey(value)] || map[fallbackKey];
  return `<span style="display: inline-block; padding: 2px 10px; border-radius: 9999px; background-color: ${entry.bg}; color: ${entry.color}; font-size: 11px; font-weight: 700; border: 1px solid ${entry.border};">${entry.label}</span>`;
};

const formatDate = (value) => {
  if (!value) return "—";
  try {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    return d.toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return String(value);
  }
};

export const buildProjectCreatedEmail = ({
  recipientName,
  project = {},
  creatorName,
  projectLink,
}) => {
  const rawProjectName = project.name || "Untitled Project";
  const safeRecipient = escapeHtml(recipientName || "there");
  const safeProject = escapeHtml(rawProjectName);
  const safeDescription = escapeHtml(project.description || "");
  const safeCreator = escapeHtml(creatorName || "A teammate");

  const statusChip = chip(STATUS_CHIPS, project.status, "ACTIVE");
  const priorityChip = chip(PRIORITY_CHIPS, project.priority, "MEDIUM");

  const bodyHtml = `
    <p style="margin: 0 0 14px 0; font-size: 15px; color: ${BRAND_COLORS.ink};">Hello <strong>${safeRecipient}</strong>,</p>
    <p style="margin: 0 0 18px 0; font-size: 14px; color: ${BRAND_COLORS.body};">
      You&apos;ve been added to a new project <strong>${safeProject}</strong> by <strong>${safeCreator}</strong> on <strong>${escapeHtml(BRAND.PRODUCT_NAME)}</strong>.
    </p>

    ${renderKeyValueCard({
      heading: "Project Details",
      rows: [
        { label: "Project Name", value: rawProjectName, bold: true },
        project.key ? { label: "Project Key", value: project.key, bold: true } : null,
        { label: "Status", value: statusChip, isHtml: true },
        { label: "Priority", value: priorityChip, isHtml: true },
        { label: "Created By", value: creatorName || "A teammate" },
        { label: "Start Date", value: formatDate(project.startDate) },
        { label: "Due Date", value: formatDate(project.dueDate) },
      ],
    })}

    ${
      safeDescription
        ? `<div style="margin: 0 0 22px 0; padding: 14px 16px; background-color: ${BRAND_COLORS.surfaceSubtle}; border: 1px solid ${BRAND_COLORS.borderDefault}; border-radius: 8px;">
            <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: ${BRAND_COLORS.muted}; margin-bottom: 6px;">Description</div>
            <p style="margin: 0; font-size: 13px; color: ${BRAND_COLORS.body}; line-height: 1.6;">${safeDescription}</p>
          </div>`
        : ""
    }

    ${renderPrimaryButton({
      href: projectLink || BRAND.PRODUCT_URL,
      label: "Open Project",
    })}
  `;

  const html = renderBaseEmailTemplate({
    title: "New Project Created",
    subtitle: `You've been added to ${rawProjectName}`,
    eyebrow: BRAND.PRODUCT_NAME,
    preheader: `${creatorName || "A teammate"} added you to project ${rawProjectName}.`,
    badge: { label: "New Project", tone: "primary" },
    bodyHtml,
    footerNote: "If you were not expecting to be added to this project, please contact your workspace administrator.",
    isAuth: false,
  });

  return {
    subject: `You've been added to project "${rawProjectName}" on ${BRAND.PRODUCT_NAME}`,
    html,
    text: htmlToPlainText(html),
  };
};

export const buildProjectUpdatedEmail = ({
  recipientName,
  project = {},
  changes = [],
  changedBy,
  projectLink,
}) => {
  const rawProjectName = project.name || "Untitled Project";
  const safeRecipient = escapeHtml(recipientName || "there");
  const safeProject = escapeHtml(rawProjectName);
  const safeChangedBy = escapeHtml(changedBy || "A teammate");

  const mappedRows = changes.map((c) => ({
    label: c.field,
    previous: c.previous,
    current: c.current,
  }));

  const bodyHtml = `
    <p style="margin: 0 0 14px 0; font-size: 15px; color: ${BRAND_COLORS.ink};">Hello <strong>${safeRecipient}</strong>,</p>
    <p style="margin: 0 0 18px 0; font-size: 14px; color: ${BRAND_COLORS.body};">
      The project <strong>${safeProject}</strong> was updated by <strong>${safeChangedBy}</strong> on <strong>${escapeHtml(BRAND.PRODUCT_NAME)}</strong>.
    </p>

    ${renderChangesDiffTable({
      attributeHeader: "Field",
      rows: mappedRows,
      emptyMessage: "No meaningful changes detected.",
    })}

    ${renderPrimaryButton({
      href: projectLink || BRAND.PRODUCT_URL,
      label: "View Project",
    })}
  `;

  const html = renderBaseEmailTemplate({
    title: "Project Updated",
    subtitle: `Changes to ${rawProjectName}`,
    eyebrow: BRAND.PRODUCT_NAME,
    preheader: `${changedBy || "A teammate"} updated project ${rawProjectName}.`,
    badge: { label: "Updated", tone: "primary" },
    bodyHtml,
    footerNote: "You are receiving this email because you are a member of this project.",
    isAuth: false,
  });

  return {
    subject: `Project updated: ${rawProjectName} on ${BRAND.PRODUCT_NAME}`,
    html,
    text: htmlToPlainText(html),
  };
};

export const buildProjectMemberAddedEmail = ({
  recipientName,
  project = {},
  addedBy,
  role = "Member",
  projectLink,
}) => {
  const rawProjectName = project.name || "Untitled Project";
  const safeRecipient = escapeHtml(recipientName || "there");
  const safeProject = escapeHtml(rawProjectName);
  const safeAddedBy = escapeHtml(addedBy || "A teammate");
  const safeRole = escapeHtml(role || "Member");

  const rolePill = `<span style="display: inline-block; padding: 2px 10px; border-radius: 9999px; background-color: ${BRAND_COLORS.primaryLight}; color: ${BRAND_COLORS.primary}; border: 1px solid ${BRAND_COLORS.primaryBorder}; font-size: 12px; font-weight: 700;">${safeRole}</span>`;

  const bodyHtml = `
    <p style="margin: 0 0 14px 0; font-size: 15px; color: ${BRAND_COLORS.ink};">Hello <strong>${safeRecipient}</strong>,</p>
    <p style="margin: 0 0 18px 0; font-size: 14px; color: ${BRAND_COLORS.body};">
      You&apos;ve been added to the project <strong>${safeProject}</strong> on <strong>${escapeHtml(BRAND.PRODUCT_NAME)}</strong> by <strong>${safeAddedBy}</strong>.
    </p>
    ${renderKeyValueCard({
      heading: "Membership Details",
      rows: [
        { label: "Project", value: rawProjectName, bold: true },
        { label: "Role", value: rolePill, isHtml: true },
        { label: "Added By", value: addedBy || "A teammate" },
      ],
    })}
    ${renderPrimaryButton({
      href: projectLink || BRAND.PRODUCT_URL,
      label: "Open Project",
    })}
  `;

  const html = renderBaseEmailTemplate({
    title: "Added to a Project",
    subtitle: `You're now a member of ${rawProjectName}`,
    eyebrow: BRAND.PRODUCT_NAME,
    preheader: `${addedBy || "A teammate"} added you to ${rawProjectName}.`,
    badge: { label: "Team Update", tone: "success" },
    bodyHtml,
    footerNote: "If you were not expecting to be added to this project, please contact your workspace administrator.",
    isAuth: false,
  });

  return {
    subject: `You've been added to project "${rawProjectName}" on ${BRAND.PRODUCT_NAME}`,
    html,
    text: htmlToPlainText(html),
  };
};

export default {
  buildProjectCreatedEmail,
  buildProjectUpdatedEmail,
  buildProjectMemberAddedEmail,
};
