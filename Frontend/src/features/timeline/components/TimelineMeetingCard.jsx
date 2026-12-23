import React from "react";
import { Copy, Pencil, Trash2 } from "lucide-react";
import { Avatar } from "../../../shared/components/ui/Avatar.jsx";
import { showToast } from "../../../shared/utils/toast.js";

function formatClock12(hhmm) {
  if (!hhmm || typeof hhmm !== "string" || !hhmm.includes(":")) return hhmm || "";
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

function formatCompactTimeRange(startTime, endTime) {
  if (!startTime || !endTime) return "";
  const start = formatClock12(startTime);
  const end = formatClock12(endTime);
  const startSuffix = start.slice(-2);
  const endSuffix = end.slice(-2);
  if (startSuffix === endSuffix) {
    return `${start.slice(0, -3)}–${end}`;
  }
  return `${start}–${end}`;
}

function computeDurationLabel(startTime, endTime) {
  if (!startTime || !endTime) return "";
  const [sh, sm] = startTime.split(":").map(Number);
  const [eh, em] = endTime.split(":").map(Number);
  if ([sh, sm, eh, em].some(Number.isNaN)) return "";
  const mins = eh * 60 + em - (sh * 60 + sm);
  if (mins <= 0) return "";
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
}

export function isMeetingExpired(meeting) {
  if (!meeting) return false;
  if (meeting.isExpired) return true;
  if (meeting.status === "completed" || meeting.status === "cancelled") return true;
  if (!meeting.date || !meeting.endTime) return false;

  const tz = meeting.timezone || "Asia/Kolkata";
  try {
    const fmt = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    const parts = Object.fromEntries(
      fmt.formatToParts(new Date()).map((p) => [p.type, p.value])
    );
    const nowDate = `${parts.year}-${parts.month}-${parts.day}`;
    const nowHour = parts.hour === "24" ? "00" : parts.hour;
    const nowTime = `${nowHour}:${parts.minute}`;
    return meeting.date < nowDate || (meeting.date === nowDate && meeting.endTime <= nowTime);
  } catch {
    return false;
  }
}

/**
 * Feature Component: TimelineMeetingCard
 * Layer: features/timeline/components/
 * Responsibility: Clean double-height (2-row) Google Meet timeline card.
 * Soft warm gold theme for active meetings; muted grey "Ended" state once expired.
 */
export const TimelineMeetingCard = React.memo(function TimelineMeetingCard({
  meeting,
  leftPercent,
  widthPercent,
  canManage = false,
  onEdit,
  onDelete,
}) {
  const durationLabel = computeDurationLabel(meeting.startTime, meeting.endTime);
  const timeRange = formatCompactTimeRange(meeting.startTime, meeting.endTime);
  const host =
    meeting.createdBy && typeof meeting.createdBy === "object"
      ? meeting.createdBy
      : null;
  const hostId = String(host?.id || host?._id || meeting.createdBy || "");
  const allAttendees = Array.isArray(meeting.attendees) ? meeting.attendees : [];
  const otherAttendees = host
    ? allAttendees.filter((a) => String(a?.id || a?._id || a) !== hostId)
    : allAttendees;
  const expired = isMeetingExpired(meeting);

  const handleCopy = async (e) => {
    e.stopPropagation();
    if (!meeting.meetLink || expired) return;
    try {
      await navigator.clipboard.writeText(meeting.meetLink);
      showToast.success("Google Meet link copied!");
    } catch {
      showToast.error("Could not copy Meet link.");
    }
  };

  return (
    <div
      style={{
        left: `${leftPercent}%`,
        width: `${widthPercent}%`,
        minWidth: "256px",
        height: "60px",
        top: "50%",
        transform: "translateY(-50%)",
        borderLeft: expired ? "3px solid #94a3b8" : "3px solid #f59e0b",
        background: expired
          ? "#f8fafc"
          : "linear-gradient(90deg, #FFFDF5 0%, #FFF9FB 55%, #FFFFFF 100%)",
      }}
      title={`${meeting.title}${timeRange ? ` · ${timeRange}` : ""}${expired ? " (Ended)" : ""}`}
      className={`group absolute rounded-lg border px-2.5 py-1.5 flex flex-col justify-between gap-1 z-10 hover:z-20 transition-all ${
        expired
          ? "border-slate-200 opacity-80"
          : "border-amber-200/75 hover:border-amber-300/90 shadow-[0_1px_2px_rgba(245,158,11,0.08),0_1px_2px_rgba(15,23,42,0.03)] hover:shadow-sm"
      }`}
    >
      {/* Row 1: Google Meet SVG Icon + Title + Authorized Edit/Delete */}
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <img
            src="/Google_Meet_icon.svg"
            alt="Google Meet"
            className={`w-4 h-4 shrink-0 ${expired ? "grayscale opacity-60" : ""}`}
          />
          <span
            className={`text-[12px] font-bold truncate leading-tight ${
              expired ? "text-slate-500 line-through" : "text-slate-900"
            }`}
          >
            {meeting.title}
          </span>
          {expired && (
            <span className="text-[9.5px] font-semibold text-slate-500 bg-slate-200/80 px-1.5 py-0.5 rounded-md shrink-0 leading-none">
              Ended
            </span>
          )}
        </div>

        {canManage && (
          <div className="flex items-center gap-0.5 shrink-0 opacity-75 group-hover:opacity-100 transition-opacity">
            {!expired && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onEdit?.(meeting);
                }}
                title="Edit meeting"
                aria-label="Edit meeting"
                className="p-1 rounded-md text-slate-400 hover:text-amber-700 hover:bg-white cursor-pointer transition-colors"
              >
                <Pencil size={11} />
              </button>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDelete?.(meeting);
              }}
              title="Delete meeting"
              aria-label="Delete meeting"
              className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer transition-colors"
            >
              <Trash2 size={11} />
            </button>
          </div>
        )}
      </div>

      {/* Row 2: Time Range + Duration Pill | Avatars + Copy + Join/Ended */}
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-1.5 min-w-0">
          {timeRange && (
            <span
              className={`text-[10.5px] font-medium whitespace-nowrap tabular-nums ${
                expired ? "text-slate-400" : "text-slate-600"
              }`}
            >
              {timeRange}
            </span>
          )}
          {durationLabel && (
            <span
              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full shrink-0 leading-none tabular-nums ${
                expired
                  ? "text-slate-500 bg-slate-200/70"
                  : "text-amber-800 bg-amber-100/70"
              }`}
            >
              {durationLabel}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {(host || otherAttendees.length > 0) && (
            <div className={`flex items-center gap-1.5 ${expired ? "opacity-60" : ""}`}>
              {host && (
                <div
                  title={`Host: ${host.name || host.email || "Host"}`}
                  className="shrink-0"
                >
                  <Avatar
                    src={host.avatar}
                    name={host.name || host.email || "Host"}
                    size="xxs"
                    className={`w-5 h-5 ring-2 ${
                      expired ? "ring-slate-300" : "ring-amber-300"
                    }`}
                  />
                </div>
              )}
              {otherAttendees.length > 0 && (
                <div className="flex items-center -space-x-1.5">
                  {otherAttendees.slice(0, 3).map((a, idx) => (
                    <Avatar
                      key={a.id || a._id || idx}
                      src={a.avatar}
                      name={a.name}
                      size="xxs"
                      className="w-5 h-5 border border-white"
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {meeting.meetLink &&
            (expired ? (
              <span
                className="h-6 px-2.5 rounded-md bg-slate-200 text-slate-500 text-[10.5px] font-semibold inline-flex items-center justify-center cursor-not-allowed select-none"
                title="This meeting has ended"
              >
                Expired
              </span>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleCopy}
                  title="Copy Google Meet link"
                  aria-label="Copy Google Meet link"
                  className="w-6 h-6 rounded-md bg-white hover:bg-amber-50 border border-amber-200/70 hover:border-amber-300 text-slate-500 hover:text-amber-700 inline-flex items-center justify-center cursor-pointer transition-colors"
                >
                  <Copy size={11} />
                </button>
                <a
                  href={meeting.meetLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  title="Join Google Meet"
                  className="h-6 px-2.5 rounded-md bg-amber-400/90 hover:bg-amber-400 text-amber-950 text-[10.5px] font-semibold inline-flex items-center justify-center transition-colors"
                >
                  Join
                </a>
              </>
            ))}
        </div>
      </div>
    </div>
  );
});

export default TimelineMeetingCard;
