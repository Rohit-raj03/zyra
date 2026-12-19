/**
 * Utility: timelineColors.js
 * Layer: features/timeline/utils/
 * Responsibility: Project-inherited color system for ZYRA Timeline.
 * Ensures every task bar strictly inherits its theme color from its parent project,
 * dynamically generates tints, borders, hover states, gradients, and guarantees
 * WCAG accessible text contrast.
 */

export const DEFAULT_PROJECT_COLOR = "#3f96fd";
export const STANDALONE_TASK_COLOR = "#64748b";

/**
 * Safely parse a hex color into { r, g, b } integers.
 */
export function hexToRgb(hex) {
  if (!hex || typeof hex !== "string") {
    return { r: 63, g: 150, b: 253 }; // Default #3f96fd
  }

  let clean = hex.replace("#", "").trim();

  // Support 3-digit hex e.g. #fff -> #ffffff
  if (clean.length === 3) {
    clean = clean
      .split("")
      .map((c) => c + c)
      .join("");
  }

  if (clean.length < 6) {
    return { r: 63, g: 150, b: 253 };
  }

  const r = parseInt(clean.substring(0, 2), 16);
  const g = parseInt(clean.substring(2, 4), 16);
  const b = parseInt(clean.substring(4, 6), 16);

  return {
    r: isNaN(r) ? 63 : r,
    g: isNaN(g) ? 150 : g,
    b: isNaN(b) ? 253 : b,
  };
}

/**
 * Slightly shifts RGB components for subtle gradient depth.
 */
function shiftColor(r, g, b, amount = -18) {
  const clamp = (val) => Math.max(0, Math.min(255, Math.round(val)));
  const hex = (v) => clamp(v).toString(16).padStart(2, "0");
  return `#${hex(r + amount)}${hex(g + amount)}${hex(b + amount)}`;
}

/**
 * Derive full color palette tokens from a base project color.
 */
export function deriveProjectColorTokens(baseColor) {
  const hex = baseColor && typeof baseColor === "string" ? baseColor : DEFAULT_PROJECT_COLOR;
  const { r, g, b } = hexToRgb(hex);

  // Perceived relative luminance for text contrast (ITU-R BT.601)
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  const isLight = luminance > 0.65;

  const shifted = shiftColor(r, g, b, isLight ? -25 : -18);

  return {
    primary: hex,
    gradient: `linear-gradient(135deg, ${hex} 0%, ${shifted} 100%)`,
    bgLight: `rgba(${r}, ${g}, ${b}, 0.12)`,
    bgSubtle: `rgba(${r}, ${g}, ${b}, 0.08)`,
    bgMedium: `rgba(${r}, ${g}, ${b}, 0.22)`,
    bgHover: `rgba(${r}, ${g}, ${b}, 0.18)`,
    border: `rgba(${r}, ${g}, ${b}, 0.35)`,
    borderFocus: hex,
    glow: `0 4px 14px 0 rgba(${r}, ${g}, ${b}, 0.28)`,
    progressTrack: isLight ? "rgba(0, 0, 0, 0.15)" : "rgba(255, 255, 255, 0.22)",
    progressFill: isLight ? "rgba(0, 0, 0, 0.25)" : "rgba(255, 255, 255, 0.35)",
    // Contrast text
    textColor: isLight ? "#0F172A" : "#FFFFFF",
    textSubtle: isLight ? "rgba(15, 23, 42, 0.72)" : "rgba(255, 255, 255, 0.82)",
    avatarBorder: isLight ? "rgba(15, 23, 42, 0.25)" : "rgba(255, 255, 255, 0.4)",
    badgeBg: `rgba(${r}, ${g}, ${b}, 0.14)`,
    badgeText: isLight ? "#0F172A" : hex,
  };
}

/**
 * Resolves the theme color for any given task by looking up its associated project.
 * Adheres strictly to: task.project.themeColor -> timeline task bar color.
 *
 * @param {Object} task - The task object
 * @param {Array|Map} projects - Available projects array or map from useProjects()
 * @returns {string} Hex color string
 */
export function getTaskThemeColor(task, projects = []) {
  if (!task) return DEFAULT_PROJECT_COLOR;

  // 1. Check if task has a populated project object with themeColor or color
  if (task.project && typeof task.project === "object") {
    if (task.project.themeColor) return task.project.themeColor;
    if (task.project.color) return task.project.color;
  }

  // 2. Check if project ID is available and lookup in projects list
  const projectId =
    task.projectId ||
    (typeof task.project === "string" ? task.project : null) ||
    task.project?._id ||
    task.project?.id;

  if (projectId && Array.isArray(projects)) {
    const matched = projects.find(
      (p) => (p.id || p._id) === projectId || String(p._id) === String(projectId)
    );
    if (matched) {
      if (matched.themeColor) return matched.themeColor;
      if (matched.color) return matched.color;
    }
  }

  // 3. If individual task without a project, use cohesive individual task color
  if (task.isIndividual || task.projectName === "Individual Task" || !projectId) {
    return STANDALONE_TASK_COLOR;
  }

  // 4. Default fallback
  return DEFAULT_PROJECT_COLOR;
}

/**
 * Canonical status order & metadata for Work Items grouping.
 * Preserves actual database status values without inventing new ones.
 */
export const STATUS_GROUP_ORDER = [
  "TODO",
  "IN_PROGRESS",
  "IN_REVIEW",
  "COMPLETED",
];

export const STATUS_GROUP_META = {
  TODO: {
    key: "TODO",
    label: "To Do",
    dotClass: "bg-slate-400",
    textClass: "text-slate-700",
    badgeClass: "bg-slate-100 text-slate-600 border-slate-200/80",
  },
  IN_PROGRESS: {
    key: "IN_PROGRESS",
    label: "In Progress",
    dotClass: "bg-primary",
    textClass: "text-primary-hover",
    badgeClass: "bg-primary-light text-primary-hover border-primary-subtle",
  },
  IN_REVIEW: {
    key: "IN_REVIEW",
    label: "In Review",
    dotClass: "bg-amber-500",
    textClass: "text-amber-700",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200/80",
  },
  COMPLETED: {
    key: "COMPLETED",
    label: "Completed",
    dotClass: "bg-emerald-500",
    textClass: "text-emerald-700",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
  },
};

/**
 * Normalizes task status strings (including legacy variants) into canonical group keys.
 */
export function normalizeTaskStatus(status) {
  const s = String(status || "TODO")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "_");
  if (s === "DONE" || s === "COMPLETED") return "COMPLETED";
  if (s === "IN_PROGRESS" || s === "PROGRESS") return "IN_PROGRESS";
  if (s === "IN_REVIEW" || s === "REVIEW") return "IN_REVIEW";
  return "TODO";
}

/**
 * Returns true if a task is overdue (has a valid dueDate in the past and is not completed).
 */
export function isTaskOverdue(task, nowMs = Date.now()) {
  if (!task?.dueDate) return false;
  if (normalizeTaskStatus(task.status) === "COMPLETED") return false;
  const due = new Date(task.dueDate);
  if (Number.isNaN(due.getTime())) return false;
  // If dueDate is midnight (date-only), consider it overdue after end of that local day
  const isDateOnly =
    (typeof task.dueDate === "string" && /^\d{4}-\d{2}-\d{2}(T00:00:00(\.000)?Z)?$/.test(task.dueDate.trim())) ||
    (due.getHours() === 0 && due.getMinutes() === 0 && due.getSeconds() === 0);
  if (isDateOnly) {
    const endOfDueDay = new Date(due.getFullYear(), due.getMonth(), due.getDate(), 23, 59, 59, 999);
    return endOfDueDay.getTime() < nowMs;
  }
  return due.getTime() < nowMs;
}
