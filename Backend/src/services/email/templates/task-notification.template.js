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
  TODO: { label: "To Do", color: "#64748b", bg: "#f1f5f9", border: "#cbd5e1" },
  TO_DO: { label: "To Do", color: "#64748b", bg: "#f1f5f9", border: "#cbd5e1" },
  IN_PROGRESS: { label: "In Progress", color: "#4361ee", bg: "#eef2ff", border: "#c7d2fe" },
  IN_REVIEW: { label: "In Review", color: "#d97706", bg: "#fffbeb", border: "#fde68a" },
  REVIEW: { label: "Review", color: "#d97706", bg: "#fffbeb", border: "#fde68a" },
  COMPLETED: { label: "Completed", color: "#059669", bg: "#ecfdf5", border: "#a7f3d0" },
  DONE: { label: "Done", color: "#059669", bg: "#ecfdf5", border: "#a7f3d0" },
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

/**
 * Formats assignee list cleanly (supports both string[] and user object[]).
 */
const formatAssigneeList = (users = []) => {
  if (!Array.isArray(users) || users.length === 0) return "—";
  return users
    .map((u) => {
      if (typeof u === "string") return u.trim() || "Unknown";
      return u?.name || u?.username || "Unknown";
    })
    .join(", ");
};

export const buildTaskCreatedEmail = ({
  recipientName,
  task = {},
  creatorName,
  project,
  assigneeNames = [],
  taskLink,
}) => {
  const rawTitle = task.title || "Untitled Task";
  const safeRecipient = escapeHtml(recipientName || "there");
  const safeTitle = escapeHtml(rawTitle);
  const safeDescription = escapeHtml(task.description || "");
  const safeCreator = escapeHtml(creatorName || "A teammate");
  const rawProjectName = (project && project.name) || "Individual Task";
  const rawProjectKey = (project && project.key) || "";
  const formattedAssignees = formatAssigneeList(assigneeNames);

  const statusChip = chip(STATUS_CHIPS, task.status, "TODO");
  const priorityChip = chip(PRIORITY_CHIPS, task.priority, "MEDIUM");

  const projectDisplay =
    rawProjectName && rawProjectName !== "Individual Task"
      ? `${rawProjectName}${rawProjectKey ? ` (${rawProjectKey})` : ""}`
      : null;

  const bodyHtml = `
    <p style="margin: 0 0 14px 0; font-size: 15px; color: ${BRAND_COLORS.ink};">Hello <strong>${safeRecipient}</strong>,</p>
    <p style="margin: 0 0 18px 0; font-size: 14px; color: ${BRAND_COLORS.body};">
      A new task <strong>${safeTitle}</strong> has been created by <strong>${safeCreator}</strong> on <strong>${escapeHtml(BRAND.PRODUCT_NAME)}</strong>.
    </p>

    ${renderKeyValueCard({
      heading: "Task Details",
      rows: [
        { label: "Task Title", value: rawTitle, bold: true },
        projectDisplay ? { label: "Project", value: projectDisplay } : null,
        { label: "Status", value: statusChip, isHtml: true },
        { label: "Priority", value: priorityChip, isHtml: true },
        { label: "Assignee(s)", value: formattedAssignees },
        { label: "Created By", value: creatorName || "A teammate" },
        { label: "Due Date", value: formatDate(task.dueDate) },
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
      href: taskLink || BRAND.PRODUCT_URL,
      label: "Open Task",
    })}
  `;

  const html = renderBaseEmailTemplate({
    title: "New Task Assigned",
    subtitle: `You've been assigned to ${rawTitle}`,
    eyebrow: BRAND.PRODUCT_NAME,
    preheader: `${creatorName || "A teammate"} assigned task "${rawTitle}" to you.`,
    badge: { label: "New Task", tone: "primary" },
    bodyHtml,
    footerNote: "If you were not expecting this task assignment, please contact your workspace administrator.",
    isAuth: false,
  });

  return {
    subject: `New task: ${rawTitle} on ${BRAND.PRODUCT_NAME}`,
    html,
    text: htmlToPlainText(html),
  };
};

export const buildTaskUpdatedEmail = ({
  recipientName,
  task = {},
  changes = [],
  project,
  changedBy,
  taskLink,
}) => {
  const rawTitle = task.title || "Untitled Task";
  const safeRecipient = escapeHtml(recipientName || "there");
  const safeTitle = escapeHtml(rawTitle);
  const safeChangedBy = escapeHtml(changedBy || "A teammate");
  const safeProjectName = escapeHtml((project && project.name) || "Individual Task");

  const mappedRows = changes.map((c) => ({
    label: c.field,
    previous: c.previous,
    current: c.current,
  }));

  const bodyHtml = `
    <p style="margin: 0 0 14px 0; font-size: 15px; color: ${BRAND_COLORS.ink};">Hello <strong>${safeRecipient}</strong>,</p>
    <p style="margin: 0 0 18px 0; font-size: 14px; color: ${BRAND_COLORS.body};">
      The task <strong>${safeTitle}</strong> was updated by <strong>${safeChangedBy}</strong> in project <strong>${safeProjectName}</strong> on <strong>${escapeHtml(BRAND.PRODUCT_NAME)}</strong>.
    </p>

    ${renderChangesDiffTable({
      attributeHeader: "Field",
      rows: mappedRows,
      emptyMessage: "No meaningful changes detected.",
    })}

    ${renderPrimaryButton({
      href: taskLink || BRAND.PRODUCT_URL,
      label: "View Task",
    })}
  `;

  const html = renderBaseEmailTemplate({
    title: "Task Updated",
    subtitle: `Changes to ${rawTitle}`,
    eyebrow: BRAND.PRODUCT_NAME,
    preheader: `${changedBy || "A teammate"} updated task "${rawTitle}".`,
    badge: { label: "Updated", tone: "primary" },
    bodyHtml,
    footerNote: "You are receiving this email because you are assigned to or a member of this task.",
    isAuth: false,
  });

  return {
    subject: `Task updated: ${rawTitle} on ${BRAND.PRODUCT_NAME}`,
    html,
    text: htmlToPlainText(html),
  };
};

export const buildTaskAssignedEmail = ({
  recipientName,
  task = {},
  assignedBy,
  project,
  taskLink,
}) => {
  const rawTitle = task.title || "Untitled Task";
  const safeRecipient = escapeHtml(recipientName || "there");
  const safeTitle = escapeHtml(rawTitle);
  const safeAssignedBy = escapeHtml(assignedBy || "A teammate");
  const rawProjectName = (project && project.name) || "Individual Task";
  const safeProjectName = escapeHtml(rawProjectName);

  const priorityChip = chip(PRIORITY_CHIPS, task.priority, "MEDIUM");

  const bodyHtml = `
    <p style="margin: 0 0 14px 0; font-size: 15px; color: ${BRAND_COLORS.ink};">Hello <strong>${safeRecipient}</strong>,</p>
    <p style="margin: 0 0 18px 0; font-size: 14px; color: ${BRAND_COLORS.body};">
      You&apos;ve been assigned to the task <strong>${safeTitle}</strong> in project <strong>${safeProjectName}</strong> by <strong>${safeAssignedBy}</strong> on <strong>${escapeHtml(BRAND.PRODUCT_NAME)}</strong>.
    </p>

    ${renderKeyValueCard({
      heading: "Assignment Overview",
      rows: [
        { label: "Task", value: rawTitle, bold: true },
        { label: "Project", value: rawProjectName },
        { label: "Priority", value: priorityChip, isHtml: true },
        { label: "Due Date", value: formatDate(task.dueDate) },
      ],
    })}

    ${renderPrimaryButton({
      href: taskLink || BRAND.PRODUCT_URL,
      label: "Open Task",
    })}
  `;

  const html = renderBaseEmailTemplate({
    title: "Task Assigned to You",
    subtitle: `You're now assigned to ${rawTitle}`,
    eyebrow: BRAND.PRODUCT_NAME,
    preheader: `${assignedBy || "A teammate"} assigned "${rawTitle}" to you.`,
    badge: { label: "Assigned", tone: "primary" },
    bodyHtml,
    footerNote: "If you were not expecting this assignment, please contact your workspace administrator.",
    isAuth: false,
  });

  return {
    subject: `You've been assigned to task "${rawTitle}" on ${BRAND.PRODUCT_NAME}`,
    html,
    text: htmlToPlainText(html),
  };
};

export const buildTaskMemberAddedEmail = ({
  recipientName,
  task = {},
  addedBy,
  project,
  role = "Member",
  taskLink,
}) => {
  const rawTitle = task.title || "Untitled Task";
  const safeRecipient = escapeHtml(recipientName || "there");
  const safeTitle = escapeHtml(rawTitle);
  const safeAddedBy = escapeHtml(addedBy || "A teammate");
  const rawProjectName = (project && project.name) || "Individual Task";
  const safeProjectName = escapeHtml(rawProjectName);
  const safeRole = escapeHtml(role || "Member");

  const rolePill = `<span style="display: inline-block; padding: 2px 10px; border-radius: 9999px; background-color: ${BRAND_COLORS.primaryLight}; color: ${BRAND_COLORS.primary}; border: 1px solid ${BRAND_COLORS.primaryBorder}; font-size: 12px; font-weight: 700;">${safeRole}</span>`;

  const bodyHtml = `
    <p style="margin: 0 0 14px 0; font-size: 15px; color: ${BRAND_COLORS.ink};">Hello <strong>${safeRecipient}</strong>,</p>
    <p style="margin: 0 0 18px 0; font-size: 14px; color: ${BRAND_COLORS.body};">
      You&apos;ve been added as a member to the task <strong>${safeTitle}</strong> in project <strong>${safeProjectName}</strong> by <strong>${safeAddedBy}</strong>.
    </p>
    ${renderKeyValueCard({
      heading: "Task Membership",
      rows: [
        { label: "Task", value: rawTitle, bold: true },
        { label: "Project", value: rawProjectName },
        { label: "Role", value: rolePill, isHtml: true },
      ],
    })}
    ${renderPrimaryButton({
      href: taskLink || BRAND.PRODUCT_URL,
      label: "Open Task",
    })}
  `;

  const html = renderBaseEmailTemplate({
    title: "Added to a Task",
    subtitle: `You're now a member of ${rawTitle}`,
    eyebrow: BRAND.PRODUCT_NAME,
    preheader: `${addedBy || "A teammate"} added you to task "${rawTitle}".`,
    badge: { label: "Collaborator", tone: "success" },
    bodyHtml,
    footerNote: "If you were not expecting to be added to this task, please contact your workspace administrator.",
    isAuth: false,
  });

  return {
    subject: `You've been added to task "${rawTitle}" on ${BRAND.PRODUCT_NAME}`,
    html,
    text: htmlToPlainText(html),
  };
};

export default {
  buildTaskCreatedEmail,
  buildTaskUpdatedEmail,
  buildTaskAssignedEmail,
  buildTaskMemberAddedEmail,
};
