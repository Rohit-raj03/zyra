import mongoose from "mongoose";
import UserModel from "../models/user.model.js";
import {
  buildTaskCreatedEmail,
  buildTaskUpdatedEmail,
  buildTaskAssignedEmail,
  buildTaskMemberAddedEmail,
} from "../services/email/templates/task-notification.template.js";
import { sendEmail } from "../services/email/email.service.js";
import { BRAND } from "../constants/branding.js";
import config from "../config/config.js";

/**
 * Build the app deep link to a task.
 */
export const taskLink = (taskId) => {
  const base = config.CLIENT_URL || BRAND.PRODUCT_URL;
  return `${base}/tasks/${taskId}`;
};

/**
 * Deduplicate recipient entries by email, preserving order.
 * Each entry: { email, name, _id }.
 */
export const dedupeRecipients = (entries = []) => {
  const seen = new Set();
  const unique = [];
  for (const entry of entries) {
    if (!entry || !entry.email) continue;
    const email = String(entry.email).trim().toLowerCase();
    if (!email || seen.has(email)) continue;
    seen.add(email);
    unique.push({ email, name: entry.name || "", _id: entry._id });
  }
  return unique;
};

/**
 * Resolve recipient entries for a list of assignee user IDs by fetching users.
 * Only includes active users with an email address.
 *
 * @param {string[]} userIds
 * @returns {Promise<Array<{email: string, name: string, _id: string}>>}
 */
export const resolveAssigneeRecipients = async (userIds = []) => {
  if (!Array.isArray(userIds) || userIds.length === 0) return [];
  const validIds = userIds.filter((id) =>
    id && mongoose.Types.ObjectId.isValid(id),
  );
  if (validIds.length === 0) return [];
  const users = await UserModel.find({ _id: { $in: validIds } }).select(
    "name email username isActive",
  );
  const entries = [];
  for (const u of users || []) {
    if (!u.isActive) continue;
    const email = u.email ? String(u.email).trim() : "";
    if (!email) continue;
    entries.push({ email, name: u.name || u.username || "", _id: u._id.toString() });
  }
  return dedupeRecipients(entries);
};

/**
 * Resolve recipient entries for task members (creator + assignees), excluding
 * any that should not receive notification. Used for task update notifications.
 *
 * @param {object} task - populated task document
 * @param {string[]} [excludeIds] - user IDs to exclude (e.g. the actor)
 * @returns {Promise<Array<{email: string, name: string, _id: string}>>}
 */
export const resolveTaskMemberRecipients = async (task, excludeIds = []) => {
  const excludeSet = new Set(
    (excludeIds || []).map((id) => String(id)),
  );
  const candidateIds = [];
  const creatorId = (task.creator?._id || task.creator)?.toString();
  if (creatorId) candidateIds.push(creatorId);
  if (Array.isArray(task.assignees)) {
    for (const a of task.assignees) {
      const id = (a?._id || a?.id || a)?.toString();
      if (id) candidateIds.push(id);
    }
  }
  const uniqueIds = [...new Set(candidateIds.filter(Boolean))];
  const all = await resolveAssigneeRecipients(uniqueIds);
  return all.filter((r) => !excludeSet.has(r._id));
};

/**
 * Send an email to a list of recipients, one email per recipient.
 * Failures are caught and logged so a single delivery failure never rolls
 * back the database operation that triggered the email.
 *
 * @param {Array<{email: string, name: string}>} recipients
 * @param {object} emailPayload - { subject, html, text }
 * @param {object} [options]
 * @param {string} [options.fromName]
 * @returns {Promise<{ sent: number, failed: number, results: Array }>}
 */
export const sendToRecipients = async (recipients, emailPayload, options = {}) => {
  const results = [];
  let sent = 0;
  let failed = 0;

  for (const recipient of recipients) {
    try {
      const result = await sendEmail({
        to: recipient.email,
        fromName: options.fromName || BRAND.PRODUCT_NAME,
        ...emailPayload,
      });
      results.push({ email: recipient.email, success: Boolean(result?.success), error: result?.error });
      if (result?.success) sent += 1;
      else failed += 1;
    } catch (err) {
      results.push({ email: recipient.email, success: false, error: err?.message || "Unknown error" });
      failed += 1;
    }
  }

  return { sent, failed, results };
};

/**
 * Extract changed fields between previous and current task values.
 * Returns array of { field, previous, current } for meaningful changes only.
 *
 * @param {object} previous
 * @param {object} current
 * @param {string[]} fields
 * @returns {Array<{field: string, previous: any, current: any}>}
 */
export const extractTaskChanges = (previous, current, fields = []) => {
  const changes = [];
  for (const field of fields) {
    const prev = previous[field];
    const curr = current[field];
    const prevStr = prev === undefined || prev === null ? "" : String(prev);
    const currStr = curr === undefined || curr === null ? "" : String(curr);
    if (prevStr !== currStr) {
      changes.push({ field, previous: prevStr, current: currStr });
    }
  }
  return changes;
};

/**
 * Send task creation emails to all assigned members.
 * Non-blocking: failures do not affect the task creation response.
 *
 * @param {object} task - created/populated task document
 * @param {object} creator - user who created the task
 * @param {object} project - { name, key }
 * @param {string[]} assigneeIds - assigned user IDs
 * @returns {Promise<void>}
 */
export const notifyTaskCreated = async (task, creator, project, assigneeIds = []) => {
  try {
    const recipients = await resolveAssigneeRecipients(assigneeIds);
    if (recipients.length === 0) return;

    // Build assignee names map for the template
    const userMap = new Map();
    for (const r of recipients) userMap.set(r._id, r.name);
    const assigneeNames = (assigneeIds || [])
      .map((id) => userMap.get(id) || "")
      .filter(Boolean);

    const link = taskLink(task._id || task.id);
    const emailPayload = buildTaskCreatedEmail({
      recipientName: "Team Member",
      task: {
        title: task.title,
        description: task.description,
        status: task.status,
        priority: task.priority,
        dueDate: task.dueDate,
      },
      creatorName: creator.name || creator.username || "A teammate",
      project: { name: project && project.name, key: project && project.key },
      assigneeNames,
      taskLink: link,
    });

    await Promise.allSettled(
      recipients.map((r) =>
        sendEmail({
          to: r.email,
          fromName: BRAND.PRODUCT_NAME,
          recipientName: r.name,
          ...emailPayload,
        }).catch((err) =>
          console.error(
            `[TaskCreatedEmail] delivery failed to ${r.email}:`,
            err?.message || err,
          ),
        ),
      ),
    );
  } catch (err) {
    console.error("[TaskCreatedEmail] error:", err?.message || err);
  }
};

/**
 * Send task update emails to relevant task members about meaningful changes.
 * Only sends when there are changes.
 * Non-blocking.
 *
 * @param {object} task - updated/populated task document
 * @param {object} previous - previous task values
 * @param {object} changedBy - user who made the update
 * @param {object} project - { name, key }
 * @param {string[]} fields - fields to compare for changes
 * @param {string[]} [excludeIds] - user IDs to exclude (e.g. the actor)
 * @returns {Promise<void>}
 */
export const notifyTaskUpdated = async (
  task,
  previous,
  changedBy,
  project,
  fields = ["title", "description", "status", "priority", "dueDate"],
  excludeIds = [],
) => {
  try {
    const changes = extractTaskChanges(previous, task, fields);
    if (changes.length === 0) return;

    const recipients = await resolveTaskMemberRecipients(task, excludeIds);
    if (recipients.length === 0) return;

    const link = taskLink(task._id || task.id);
    const emailPayload = buildTaskUpdatedEmail({
      recipientName: "Team Member",
      task: { title: task.title },
      changes,
      project: { name: project && project.name, key: project && project.key },
      changedBy: changedBy.name || changedBy.username || "A teammate",
      taskLink: link,
    });

    await Promise.allSettled(
      recipients.map((r) =>
        sendEmail({
          to: r.email,
          fromName: BRAND.PRODUCT_NAME,
          recipientName: r.name,
          ...emailPayload,
        }).catch((err) =>
          console.error(
            `[TaskUpdatedEmail] delivery failed to ${r.email}:`,
            err?.message || err,
          ),
        ),
      ),
    );
  } catch (err) {
    console.error("[TaskUpdatedEmail] error:", err?.message || err);
  }
};

/**
 * Send task assignment email to newly assigned members.
 * Non-blocking.
 *
 * @param {object} task - task document
 * @param {object} project - { name, key }
 * @param {object} assignedBy - user who made the assignment
 * @param {string[]} newlyAssignedIds - IDs of newly assigned users
 * @returns {Promise<void>}
 */
export const notifyTaskAssigned = async (
  task,
  project,
  assignedBy,
  newlyAssignedIds = [],
) => {
  try {
    const recipients = await resolveAssigneeRecipients(newlyAssignedIds);
    if (recipients.length === 0) return;

    const link = taskLink(task._id || task.id);
    const basePayload = buildTaskAssignedEmail({
      recipientName: "Team Member",
      task: {
        title: task.title,
        priority: task.priority,
        dueDate: task.dueDate,
      },
      assignedBy: assignedBy.name || assignedBy.username || "A teammate",
      project: { name: project && project.name, key: project && project.key },
      taskLink: link,
    });

    await Promise.allSettled(
      recipients.map((r) =>
        sendEmail({
          to: r.email,
          fromName: BRAND.PRODUCT_NAME,
          recipientName: r.name,
          ...basePayload,
        }).catch((err) =>
          console.error(
            `[TaskAssignedEmail] delivery failed to ${r.email}:`,
            err?.message || err,
          ),
        ),
      ),
    );
  } catch (err) {
    console.error("[TaskAssignedEmail] error:", err?.message || err);
  }
};

/**
 * Send task member addition email to only newly added members.
 * Non-blocking.
 *
 * @param {object} task - task document
 * @param {object} project - { name, key }
 * @param {object} addedBy - user who added the members
 * @param {string[]} newlyAddedIds - IDs of newly added member users
 * @param {string} role - assigned role
 * @returns {Promise<void>}
 */
export const notifyTaskMemberAdded = async (
  task,
  project,
  addedBy,
  newlyAddedIds = [],
  role = "Member",
) => {
  try {
    const recipients = await resolveAssigneeRecipients(newlyAddedIds);
    if (recipients.length === 0) return;

    const link = taskLink(task._id || task.id);
    const basePayload = buildTaskMemberAddedEmail({
      recipientName: "Team Member",
      task: { title: task.title },
      addedBy: addedBy.name || addedBy.username || "A teammate",
      project: { name: project && project.name, key: project && project.key },
      role,
      taskLink: link,
    });

    await Promise.allSettled(
      recipients.map((r) =>
        sendEmail({
          to: r.email,
          fromName: BRAND.PRODUCT_NAME,
          recipientName: r.name,
          ...basePayload,
        }).catch((err) =>
          console.error(
            `[TaskMemberAddedEmail] delivery failed to ${r.email}:`,
            err?.message || err,
          ),
        ),
      ),
    );
  } catch (err) {
    console.error("[TaskMemberAddedEmail] error:", err?.message || err);
  }
};

export default {
  taskLink,
  dedupeRecipients,
  resolveAssigneeRecipients,
  resolveTaskMemberRecipients,
  sendToRecipients,
  extractTaskChanges,
  notifyTaskCreated,
  notifyTaskUpdated,
  notifyTaskAssigned,
  notifyTaskMemberAdded,
};
