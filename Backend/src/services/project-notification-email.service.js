import mongoose from "mongoose";
import UserModel from "../models/user.model.js";
import {
  buildProjectCreatedEmail,
  buildProjectUpdatedEmail,
  buildProjectMemberAddedEmail,
} from "../services/email/templates/project-notification.template.js";
import { sendEmail } from "../services/email/email.service.js";
import { BRAND } from "../constants/branding.js";
import config from "../config/config.js";

/**
 * Build the app deep link to a project.
 */
export const projectLink = (projectId) => {
  const base = config.CLIENT_URL || BRAND.PRODUCT_URL;
  return `${base}/projects/${projectId}`;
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
 * Resolve recipient list from project members (populated members.user objects).
 * Only includes active users with an email address.
 *
 * @param {object} project - populated project document
 * @returns {Array<{email: string, name: string, _id: string}>}
 */
export const resolveProjectMemberRecipients = (project) => {
  if (!project || !Array.isArray(project.members)) return [];
  const entries = [];
  for (const m of project.members) {
    const user = m.user || {};
    const email = user.email ? String(user.email).trim() : "";
    if (!email) continue;
    entries.push({
      email,
      name: user.name || user.username || "",
      _id: (user._id || user.id || m.user)?.toString() || "",
    });
  }
  return dedupeRecipients(entries);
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
 * Extract changed fields between previous and current project values.
 * Returns array of { field, previous, current } for meaningful changes only.
 *
 * @param {object} previous
 * @param {object} current
 * @param {string[]} fields
 * @returns {Array<{field: string, previous: any, current: any}>}
 */
export const extractProjectChanges = (previous, current, fields = []) => {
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
 * Send project creation emails to all members added to the project.
 * Non-blocking: failures do not affect the project creation response.
 *
 * @param {object} project - created/populated project document
 * @param {object} creator - user who created the project
 * @returns {Promise<void>}
 */
export const notifyProjectCreated = async (project, creator) => {
  try {
    const recipients = resolveProjectMemberRecipients(project);
    if (recipients.length === 0) return;

    const projectData = {
      name: project.name,
      description: project.description,
      status: project.status,
      priority: project.priority,
      key: project.key,
      startDate: project.startDate,
      dueDate: project.dueDate,
    };
    const link = projectLink(project._id || project.id);

    await Promise.allSettled(
      recipients.map((r) =>
        sendEmail({
          to: r.email,
          fromName: BRAND.PRODUCT_NAME,
          ...buildProjectCreatedEmail({
            recipientName: r.name,
            project: projectData,
            creatorName: creator.name || creator.username || "A teammate",
            projectLink: link,
          }),
        }).catch((err) =>
          console.error(
            `[ProjectCreatedEmail] delivery failed to ${r.email}:`,
            err?.message || err,
          ),
        ),
      ),
    );
  } catch (err) {
    console.error("[ProjectCreatedEmail] error:", err?.message || err);
  }
};

/**
 * Send project update emails to all project members.
 * Only sends when there are meaningful changes.
 * Non-blocking.
 *
 * @param {object} project - updated/populated project document
 * @param {object} previous - previous project values
 * @param {object} changedBy - user who made the update
 * @param {string[]} fields - fields to compare for changes
 * @returns {Promise<void>}
 */
export const notifyProjectUpdated = async (
  project,
  previous,
  changedBy,
  fields = ["name", "description", "status", "priority", "dueDate", "budget"],
  excludeIds = [],
) => {
  try {
    const changes = extractProjectChanges(previous, project, fields);
    if (changes.length === 0) return;

    const recipients = resolveProjectMemberRecipients(project).filter(
      (r) => !excludeIds.includes(String(r._id)),
    );
    if (recipients.length === 0) return;

    const link = projectLink(project._id || project.id);
    const email = buildProjectUpdatedEmail({
      recipientName: "Team Member",
      project: project,
      changes,
      changedBy: changedBy.name || changedBy.username || "A teammate",
      projectLink: link,
    });

    await Promise.allSettled(
      recipients.map((r) =>
        sendEmail({
          to: r.email,
          fromName: BRAND.PRODUCT_NAME,
          ...email,
        }).catch((err) =>
          console.error(
            `[ProjectUpdatedEmail] delivery failed to ${r.email}:`,
            err?.message || err,
          ),
        ),
      ),
    );
  } catch (err) {
    console.error("[ProjectUpdatedEmail] error:", err?.message || err);
  }
};

/**
 * Send project member addition email to only the newly added member.
 * Non-blocking.
 *
 * @param {object} project - project document (populated with name)
 * @param {object} newMember - { user: { email, name, _id } }
 * @param {object} addedBy - user who added the member
 * @param {string} role - assigned role
 * @returns {Promise<void>}
 */
export const notifyProjectMemberAdded = async (
  project,
  newMember,
  addedBy,
  role = "Member",
) => {
  try {
    const user = newMember.user || newMember;
    const email = user.email;
    const name = user.name || user.username || "";
    if (!email) return;

    // Skip self-add: the actor adding themselves should not get an email
    if (addedBy?._id?.toString() === user._id?.toString()) return;

    const link = projectLink(project._id || project.id);
    const emailPayload = buildProjectMemberAddedEmail({
      recipientName: name,
      project: { name: project.name },
      addedBy: addedBy.name || addedBy.username || "A teammate",
      role,
      projectLink: link,
    });

    await sendEmail({
      to: email,
      fromName: BRAND.PRODUCT_NAME,
      ...emailPayload,
    }).catch((err) =>
      console.error(
        `[ProjectMemberAddedEmail] delivery failed to ${email}:`,
        err?.message || err,
      ),
    );
  } catch (err) {
    console.error("[ProjectMemberAddedEmail] error:", err?.message || err);
  }
};

export default {
  projectLink,
  dedupeRecipients,
  resolveProjectMemberRecipients,
  sendToRecipients,
  extractProjectChanges,
  notifyProjectCreated,
  notifyProjectUpdated,
  notifyProjectMemberAdded,
};
