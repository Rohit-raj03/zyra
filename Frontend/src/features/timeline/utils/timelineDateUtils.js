/**
 * Utility: timelineDateUtils.js
 * Layer: features/timeline/utils/
 * Responsibility: Timezone-aware date range generation (Day hourly, Week daily,
 * Month daily, Quarter with month/week subdivisions), Gantt coordinate calculation,
 * date-only vs timed task handling, and Google Calendar event normalization.
 */

import { normalizeTimezone } from "../../../shared/constants/timezones.js";

const DAY_NAMES_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAY_NAMES_FULL = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
const MONTH_NAMES_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const MONTH_NAMES_FULL = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/**
 * Format a Date object to YYYY-MM-DD in local calendar coordinates.
 */
export function toISODate(date) {
  if (!date) return "";
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return "";
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Check if two dates are on the same local calendar day.
 */
export function isSameDay(d1, d2) {
  if (!d1 || !d2) return false;
  const a = new Date(d1);
  const b = new Date(d2);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return false;
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/**
 * Detects whether a date value carries an explicit non-midnight time component.
 * Date-only strings (YYYY-MM-DD or YYYY-MM-DDT00:00:00(.000)Z) return false
 * so we never invent fake hours in Day view.
 */
export function hasExplicitTime(dateVal) {
  if (!dateVal) return false;
  if (typeof dateVal === "string") {
    const trimmed = dateVal.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return false;
    if (/^\d{4}-\d{2}-\d{2}T00:00:00(\.000)?(Z|[+-]\d{2}:\d{2})?$/.test(trimmed)) {
      return false;
    }
  }
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return false;
  return !(d.getHours() === 0 && d.getMinutes() === 0 && d.getSeconds() === 0);
}

/**
 * Parses a date-only or timed value into a local Date.
 * For date-only values, anchors to local start-of-day (or end-of-day if isEnd=true)
 * to prevent UTC-to-local timezone shifting.
 */
function parseCalendarDate(dateVal, isEnd = false) {
  if (!dateVal) return null;
  if (typeof dateVal === "string") {
    const match = dateVal.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match && !hasExplicitTime(dateVal)) {
      const y = Number(match[1]);
      const m = Number(match[2]) - 1;
      const day = Number(match[3]);
      return isEnd
        ? new Date(y, m, day, 23, 59, 59, 999)
        : new Date(y, m, day, 0, 0, 0, 0);
    }
  }
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return null;
  if (!hasExplicitTime(dateVal)) {
    return isEnd
      ? new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999)
      : new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
  }
  return d;
}

/**
 * Resolve task start and due dates with safe fallbacks and time-awareness.
 */
export function resolveTaskDates(task) {
  const now = new Date();
  const hasStartTime = hasExplicitTime(task?.startDate);
  const hasDueTime = hasExplicitTime(task?.dueDate);

  let start = parseCalendarDate(task?.startDate, false);
  let due = parseCalendarDate(task?.dueDate, true);

  if (start && !due) {
    due = new Date(start.getFullYear(), start.getMonth(), start.getDate(), 23, 59, 59, 999);
  } else if (!start && due) {
    start = new Date(due.getFullYear(), due.getMonth(), due.getDate(), 0, 0, 0, 0);
  } else if (!start && !due) {
    const created = task?.createdAt ? new Date(task.createdAt) : null;
    if (created && !Number.isNaN(created.getTime())) {
      start = new Date(created.getFullYear(), created.getMonth(), created.getDate(), 0, 0, 0, 0);
    } else {
      start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    }
    due = new Date(start.getFullYear(), start.getMonth(), start.getDate(), 23, 59, 59, 999);
  }

  if (due.getTime() <= start.getTime()) {
    due = new Date(start.getTime() + 60 * 60 * 1000);
  }

  const isAllDay = !hasStartTime && !hasDueTime;
  const isSingleDay = isSameDay(start, due);

  return {
    startDate: start,
    dueDate: due,
    hasStartTime,
    hasDueTime,
    isAllDay,
    isSingleDay,
  };
}

/**
 * Formats an hour index (0..23) as "12 AM", "1 AM", ..., "11 PM".
 */
export function formatHourLabel(hour) {
  if (hour === 0) return "12 AM";
  if (hour < 12) return `${hour} AM`;
  if (hour === 12) return "12 PM";
  return `${hour - 12} PM`;
}

/**
 * Formats a time in the user's configured timezone (or browser local).
 */
export function formatTimeInZone(date, timeZone) {
  if (!date) return "";
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return "";
  const tz = normalizeTimezone(timeZone);
  try {
    return new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
      ...(tz ? { timeZone: tz } : {}),
    }).format(d);
  } catch {
    return new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
    }).format(d);
  }
}

/**
 * Returns a short timezone abbreviation (e.g. "IST", "UTC", "EST") if available.
 */
export function getTimezoneShortLabel(timeZone) {
  const tz = normalizeTimezone(timeZone);
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZoneName: "short",
      ...(tz ? { timeZone: tz } : {}),
    }).formatToParts(new Date());
    return parts.find((p) => p.type === "timeZoneName")?.value || tz || "Local";
  } catch {
    return tz || "Local";
  }
}

/**
 * Generates timeline intervals, headers, and date bounds based on active scale mode.
 * Modes supported: 'Day' (hourly), 'Week' (daily), 'Month' (daily), 'Quarter' (months + weeks)
 */
export function generateTimelineRange(
  anchorDate = new Date(),
  mode = "Day",
  timeZone = ""
) {
  const anchor = new Date(anchorDate);
  if (Number.isNaN(anchor.getTime())) {
    anchor.setTime(Date.now());
  }
  anchor.setHours(0, 0, 0, 0);

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const currentHour = now.getHours();

  const intervals = [];
  let monthGroups = [];
  let timelineStart;
  let timelineEnd;
  let rangeTitle = "";
  let primaryHeader = "";

  if (mode === "Day") {
    const dayStart = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate(), 0, 0, 0, 0);
    const dayEnd = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate(), 23, 59, 59, 999);
    const viewingToday = isSameDay(dayStart, today);

    for (let h = 0; h < 24; h++) {
      const slotStart = new Date(dayStart.getFullYear(), dayStart.getMonth(), dayStart.getDate(), h, 0, 0, 0);
      const slotEnd = new Date(dayStart.getFullYear(), dayStart.getMonth(), dayStart.getDate(), h, 59, 59, 999);
      intervals.push({
        id: `hour-${toISODate(dayStart)}-${h}`,
        hour: h,
        date: slotStart,
        label: formatHourLabel(h),
        subLabel: "",
        isToday: viewingToday,
        isCurrentHour: viewingToday && h === currentHour,
        isWeekend: dayStart.getDay() === 0 || dayStart.getDay() === 6,
        startTime: slotStart.getTime(),
        endTime: slotEnd.getTime() + 1,
      });
    }

    timelineStart = dayStart.getTime();
    timelineEnd = dayEnd.getTime() + 1;
    primaryHeader = `${DAY_NAMES_FULL[dayStart.getDay()]}, ${MONTH_NAMES_FULL[dayStart.getMonth()]} ${dayStart.getDate()}, ${dayStart.getFullYear()}`;
    rangeTitle = `${MONTH_NAMES_SHORT[dayStart.getMonth()]} ${dayStart.getDate()}, ${dayStart.getFullYear()}`;
  } else if (mode === "Week") {
    // 14-day window (3 days prior through 10 days after anchor) for crisp 2-week Gantt visibility
    const start = new Date(anchor);
    start.setDate(anchor.getDate() - 3);
    start.setHours(0, 0, 0, 0);

    for (let i = 0; i < 14; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const dEnd = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
      intervals.push({
        id: `day-${toISODate(d)}`,
        date: d,
        label: DAY_NAMES_SHORT[d.getDay()],
        subLabel: String(d.getDate()),
        dayNumber: d.getDate(),
        monthLabel: MONTH_NAMES_SHORT[d.getMonth()],
        isToday: isSameDay(d, today),
        isWeekend: d.getDay() === 0 || d.getDay() === 6,
        startTime: d.getTime(),
        endTime: dEnd.getTime() + 1,
      });
    }

    timelineStart = intervals[0].startTime;
    timelineEnd = intervals[intervals.length - 1].endTime;

    const first = intervals[0].date;
    const last = intervals[intervals.length - 1].date;
    rangeTitle =
      first.getMonth() === last.getMonth()
        ? `${MONTH_NAMES_FULL[first.getMonth()]} ${first.getFullYear()}`
        : `${MONTH_NAMES_SHORT[first.getMonth()]} – ${MONTH_NAMES_SHORT[last.getMonth()]} ${last.getFullYear()}`;
    primaryHeader = rangeTitle;
  } else if (mode === "Month") {
    const year = anchor.getFullYear();
    const month = anchor.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    for (let dayNum = 1; dayNum <= daysInMonth; dayNum++) {
      const d = new Date(year, month, dayNum, 0, 0, 0, 0);
      const dEnd = new Date(year, month, dayNum, 23, 59, 59, 999);
      intervals.push({
        id: `mday-${toISODate(d)}`,
        date: d,
        label: DAY_NAMES_SHORT[d.getDay()].slice(0, 2),
        subLabel: String(dayNum),
        dayNumber: dayNum,
        monthLabel: MONTH_NAMES_SHORT[month],
        isToday: isSameDay(d, today),
        isWeekend: d.getDay() === 0 || d.getDay() === 6,
        startTime: d.getTime(),
        endTime: dEnd.getTime() + 1,
      });
    }

    timelineStart = intervals[0].startTime;
    timelineEnd = intervals[intervals.length - 1].endTime;
    rangeTitle = `${MONTH_NAMES_FULL[month]} ${year}`;
    primaryHeader = rangeTitle;
  } else if (mode === "Quarter") {
    const year = anchor.getFullYear();
    const qIndex = Math.floor(anchor.getMonth() / 3); // 0..3
    const startMonth = qIndex * 3;
    const endMonth = startMonth + 2;

    const qStart = new Date(year, startMonth, 1, 0, 0, 0, 0);
    const qEnd = new Date(year, endMonth + 1, 0, 23, 59, 59, 999);
    timelineStart = qStart.getTime();
    timelineEnd = qEnd.getTime() + 1;
    const totalQMs = timelineEnd - timelineStart;

    // Top-level Month subdivisions
    monthGroups = [0, 1, 2].map((offset) => {
      const mIdx = startMonth + offset;
      const mStart = new Date(year, mIdx, 1, 0, 0, 0, 0);
      const mEnd = new Date(year, mIdx + 1, 0, 23, 59, 59, 999);
      const mMs = mEnd.getTime() + 1 - mStart.getTime();
      return {
        id: `qmonth-${year}-${mIdx}`,
        label: MONTH_NAMES_FULL[mIdx],
        shortLabel: MONTH_NAMES_SHORT[mIdx],
        year,
        widthPercent: (mMs / totalQMs) * 100,
        startTime: mStart.getTime(),
        endTime: mEnd.getTime() + 1,
      };
    });

    // Second-level Week subdivisions across the quarter
    let cursor = new Date(qStart);
    let weekCounter = 1;
    while (cursor.getTime() < timelineEnd) {
      const wStart = new Date(cursor);
      const wEndCandidate = new Date(wStart);
      wEndCandidate.setDate(wStart.getDate() + 6);
      wEndCandidate.setHours(23, 59, 59, 999);

      const wEnd =
        wEndCandidate.getTime() + 1 > timelineEnd
          ? new Date(timelineEnd - 1)
          : wEndCandidate;
      const wEndExclusive = wEnd.getTime() + 1;
      const hasToday = now.getTime() >= wStart.getTime() && now.getTime() < wEndExclusive;

      intervals.push({
        id: `qweek-${toISODate(wStart)}`,
        date: wStart,
        label: `W${weekCounter}`,
        subLabel:
          wStart.getMonth() === wEnd.getMonth()
            ? `${MONTH_NAMES_SHORT[wStart.getMonth()]} ${wStart.getDate()}–${wEnd.getDate()}`
            : `${MONTH_NAMES_SHORT[wStart.getMonth()]} ${wStart.getDate()}–${MONTH_NAMES_SHORT[wEnd.getMonth()]} ${wEnd.getDate()}`,
        isToday: hasToday,
        isWeekend: false,
        startTime: wStart.getTime(),
        endTime: wEndExclusive,
        widthPercent: ((wEndExclusive - wStart.getTime()) / totalQMs) * 100,
      });

      cursor = new Date(wEndExclusive);
      weekCounter += 1;
    }

    rangeTitle = `Q${qIndex + 1} ${year} (${MONTH_NAMES_SHORT[startMonth]}–${MONTH_NAMES_SHORT[endMonth]})`;
    primaryHeader = rangeTitle;
  }

  const totalMs = timelineEnd - timelineStart;
  const nowMs = Date.now();
  const todayPositionPercent =
    nowMs >= timelineStart && nowMs <= timelineEnd
      ? ((nowMs - timelineStart) / totalMs) * 100
      : null;

  return {
    intervals,
    monthGroups,
    timelineStart,
    timelineEnd,
    totalMs,
    todayPositionPercent,
    currentTimeLabel: formatTimeInZone(now, timeZone),
    timezoneLabel: getTimezoneShortLabel(timeZone),
    rangeTitle,
    primaryHeader,
  };
}

/**
 * Shifts the anchor date forward or backward based on active view mode.
 */
export function shiftAnchorDate(currentAnchor, mode, direction = 1) {
  const d = new Date(currentAnchor);
  if (mode === "Day") {
    d.setDate(d.getDate() + direction);
  } else if (mode === "Week") {
    d.setDate(d.getDate() + direction * 7);
  } else if (mode === "Month") {
    d.setMonth(d.getMonth() + direction);
  } else if (mode === "Quarter") {
    d.setMonth(d.getMonth() + direction * 3);
  }
  return d;
}

/**
 * Calculates horizontal Gantt bar position & width percentages within the timeline range.
 * Never invents fake widths for out-of-range tasks or fake hours for date-only tasks.
 */
export function calculateTaskPosition(task, timelineStart, timelineEnd, mode = "Day") {
  const { startDate, dueDate, isAllDay, isSingleDay } = resolveTaskDates(task);
  const taskStart = startDate.getTime();
  const taskEnd = dueDate.getTime();
  const totalMs = timelineEnd - timelineStart;

  const isVisible = taskEnd >= timelineStart && taskStart <= timelineEnd;
  const isOutOfViewBefore = taskEnd < timelineStart;
  const isOutOfViewAfter = taskStart > timelineEnd;

  if (!isVisible || totalMs <= 0) {
    return {
      leftPercent: 0,
      widthPercent: 0,
      startDate,
      dueDate,
      isVisible: false,
      isOutOfViewBefore,
      isOutOfViewAfter,
      isAllDay,
      isSingleDay,
    };
  }

  // In Day view, date-only tasks span the full day cleanly without inventing times
  if (mode === "Day" && isAllDay) {
    return {
      leftPercent: 0,
      widthPercent: 100,
      startDate,
      dueDate,
      isVisible: true,
      isOutOfViewBefore: false,
      isOutOfViewAfter: false,
      isAllDay: true,
      isSingleDay,
    };
  }

  const effectiveStart = Math.max(taskStart, timelineStart);
  const effectiveEnd = Math.min(taskEnd, timelineEnd);

  const leftPercent = Math.max(0, Math.min(99, ((effectiveStart - timelineStart) / totalMs) * 100));
  const rawWidthPercent = ((effectiveEnd - effectiveStart) / totalMs) * 100;
  const minWidth = mode === "Day" ? 2.5 : 1.8;
  const widthPercent = Math.min(100 - leftPercent, Math.max(minWidth, rawWidthPercent));

  return {
    leftPercent,
    widthPercent,
    startDate,
    dueDate,
    isVisible: true,
    isOutOfViewBefore: false,
    isOutOfViewAfter: false,
    isAllDay,
    isSingleDay,
  };
}

/**
 * Normalizes and deduplicates Google Calendar API event objects into timeline-compatible items.
 * Handles both all-day events (start.date) and timed events (start.dateTime).
 */
export function normalizeCalendarEvents(events = []) {
  if (!Array.isArray(events) || events.length === 0) return [];
  const seen = new Set();
  const normalized = [];

  for (const ev of events) {
    if (!ev) continue;
    const dedupKey = ev.id || ev.iCalUID || `${ev.summary || ""}-${ev.start?.dateTime || ev.start?.date || ""}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);

    const isAllDay = Boolean(ev.start?.date && !ev.start?.dateTime);
    const rawStart = ev.start?.dateTime || ev.start?.date || ev.startDate;
    const rawEnd = ev.end?.dateTime || ev.end?.date || ev.endDate;
    if (!rawStart) continue;

    const startDate = parseCalendarDate(rawStart, false);
    let endDate = parseCalendarDate(rawEnd, isAllDay);
    if (!startDate) continue;

    // Google Calendar all-day end.date is exclusive (e.g. Dec 20 for a Dec 19 all-day event)
    if (isAllDay && endDate && rawEnd && /^\d{4}-\d{2}-\d{2}$/.test(String(rawEnd).trim())) {
      endDate = new Date(endDate.getTime() - 24 * 60 * 60 * 1000);
      endDate.setHours(23, 59, 59, 999);
    }
    if (!endDate || endDate.getTime() <= startDate.getTime()) {
      endDate = new Date(startDate.getTime() + (isAllDay ? 24 : 1) * 60 * 60 * 1000 - (isAllDay ? 1 : 0));
    }

    normalized.push({
      id: ev.id || dedupKey,
      title: ev.summary || ev.title || "(No title)",
      description: ev.description || "",
      location: ev.location || "",
      htmlLink: ev.htmlLink || "",
      startDate: startDate.toISOString(),
      dueDate: endDate.toISOString(),
      isAllDay,
      isCalendarEvent: true,
      status: ev.status || "confirmed",
    });
  }

  return normalized;
}

export const DEFAULT_TIMELINE_FILTERS = {
  project: "ALL",
  status: "ALL",
  statuses: [],
  assignee: "ALL",
  priority: "ALL",
  startDate: "",
  dueDate: "",
  rangeStart: "",
  rangeEnd: "",
  completedMode: "ALL", // 'ALL' | 'HIDE' | 'ONLY'
  overdueOnly: false,
  search: "",
};
