import React, { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { createPortal } from "react-dom";
import { Clock } from "lucide-react";

const HOURS_12 = Array.from({ length: 12 }, (_, i) => i + 1); // 1..12
const MINUTES_STEP_5 = Array.from({ length: 12 }, (_, i) => i * 5); // 0,5..55
const PERIODS = ["AM", "PM"];
const POPOVER_WIDTH = 224;
const POPOVER_HEIGHT = 236;

function parse24h(hhmm = "11:00") {
  const [hStr, mStr] = String(hhmm || "11:00").split(":");
  let h24 = Number(hStr);
  let m = Number(mStr);
  if (Number.isNaN(h24) || h24 < 0 || h24 > 23) h24 = 11;
  if (Number.isNaN(m) || m < 0 || m > 59) m = 0;
  const period = h24 >= 12 ? "PM" : "AM";
  const hour12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return { hour12, minute: m, period };
}

function to24h(hour12, minute, period) {
  let h24 = hour12 % 12;
  if (period === "PM") h24 += 12;
  return `${String(h24).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

export function formatTime12h(hhmm) {
  if (!hhmm || !hhmm.includes(":")) return "";
  const { hour12, minute, period } = parse24h(hhmm);
  return `${String(hour12).padStart(2, "0")}:${String(minute).padStart(2, "0")} ${period}`;
}

/**
 * Shared UI Component: TimePicker (ReUI c-time-picker-2 popover style)
 * Portals to document.body with fixed positioning so it never clips inside modals.
 */
export const TimePicker = ({
  id,
  value = "11:00",
  onChange,
  minTime = "",
  invalid = false,
  disabled = false,
  className = "",
}) => {
  const [open, setOpen] = useState(false);
  const [popoverPos, setPopoverPos] = useState({ top: 0, left: 0 });
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);
  const parsed = useMemo(() => parse24h(value), [value]);

  const [draft, setDraft] = useState(parsed);

  const updatePosition = useCallback(() => {
    if (!triggerRef.current || typeof window === "undefined") return;
    const rect = triggerRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < POPOVER_HEIGHT + 12 && rect.top > POPOVER_HEIGHT;

    const top = openUpward
      ? Math.max(8, rect.top - POPOVER_HEIGHT - 6)
      : Math.min(window.innerHeight - POPOVER_HEIGHT - 8, rect.bottom + 6);
    const left = Math.max(
      8,
      Math.min(rect.left, window.innerWidth - POPOVER_WIDTH - 8)
    );
    setPopoverPos({ top, left });
  }, []);

  useEffect(() => {
    if (open) {
      setDraft(parse24h(value));
      updatePosition();
    }
  }, [open, value, updatePosition]);

  useEffect(() => {
    if (!open) return undefined;
    const handleOutside = (e) => {
      if (
        triggerRef.current?.contains(e.target) ||
        popoverRef.current?.contains(e.target)
      ) {
        return;
      }
      setOpen(false);
    };
    const handleEsc = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
      }
    };
    const handleReposition = () => updatePosition();

    document.addEventListener("pointerdown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, true);
    return () => {
      document.removeEventListener("pointerdown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
    };
  }, [open, updatePosition]);

  const minuteOptions = useMemo(() => {
    if (MINUTES_STEP_5.includes(draft.minute)) return MINUTES_STEP_5;
    return [...MINUTES_STEP_5, draft.minute].sort((a, b) => a - b);
  }, [draft.minute]);

  const isDraftDisabled = (h12, min, per) => {
    if (!minTime) return false;
    return to24h(h12, min, per) <= minTime;
  };

  const handleSelectHour = (h12) => {
    const next = { ...draft, hour12: h12 };
    setDraft(next);
    const val = to24h(next.hour12, next.minute, next.period);
    if (!minTime || val > minTime) onChange?.(val);
  };

  const handleSelectMinute = (min) => {
    const next = { ...draft, minute: min };
    setDraft(next);
    const val = to24h(next.hour12, next.minute, next.period);
    if (!minTime || val > minTime) onChange?.(val);
  };

  const handleSelectPeriod = (per) => {
    const next = { ...draft, period: per };
    setDraft(next);
    const val = to24h(next.hour12, next.minute, next.period);
    if (!minTime || val > minTime) onChange?.(val);
  };

  const handleNow = () => {
    const now = new Date();
    const roundedMin = Math.min(55, Math.round(now.getMinutes() / 5) * 5);
    const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(roundedMin).padStart(2, "0")}`;
    const next = parse24h(hhmm);
    setDraft(next);
    if (!minTime || hhmm > minTime) {
      onChange?.(hhmm);
    }
    setOpen(false);
  };

  const handleConfirm = () => {
    const val = to24h(draft.hour12, draft.minute, draft.period);
    if (!minTime || val > minTime) {
      onChange?.(val);
    }
    setOpen(false);
  };

  const currentIsBlocked = isDraftDisabled(draft.hour12, draft.minute, draft.period);

  const popoverNode = open ? (
    <div
      ref={popoverRef}
      role="dialog"
      aria-label="Select time"
      style={{
        position: "fixed",
        top: `${popoverPos.top}px`,
        left: `${popoverPos.left}px`,
        width: `${POPOVER_WIDTH}px`,
      }}
      className="z-[9999] rounded-xl border border-slate-200/90 bg-white shadow-[0_12px_32px_-8px_rgba(15,23,42,0.18),0_2px_8px_rgba(15,23,42,0.08)] overflow-hidden animate-in fade-in zoom-in-95 duration-100"
    >
      {/* 3 Scrollable Columns: Hour | Min | AM/PM */}
      <div className="grid grid-cols-3 divide-x divide-slate-100 p-1.5 gap-0.5">
        <div className="h-44 overflow-y-auto space-y-0.5 pr-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div className="sticky top-0 bg-white text-[10px] font-semibold uppercase tracking-wide text-slate-400 text-center py-1">
            Hr
          </div>
          {HOURS_12.map((h) => {
            const selected = draft.hour12 === h;
            const blocked = isDraftDisabled(h, draft.minute, draft.period);
            return (
              <button
                key={h}
                type="button"
                disabled={blocked}
                onClick={() => handleSelectHour(h)}
                className={`w-full py-1.5 rounded-lg text-xs font-medium tabular-nums transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                  selected
                    ? "bg-primary text-white font-semibold"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                {String(h).padStart(2, "0")}
              </button>
            );
          })}
        </div>

        <div className="h-44 overflow-y-auto space-y-0.5 px-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div className="sticky top-0 bg-white text-[10px] font-semibold uppercase tracking-wide text-slate-400 text-center py-1">
            Min
          </div>
          {minuteOptions.map((m) => {
            const selected = draft.minute === m;
            const blocked = isDraftDisabled(draft.hour12, m, draft.period);
            return (
              <button
                key={m}
                type="button"
                disabled={blocked}
                onClick={() => handleSelectMinute(m)}
                className={`w-full py-1.5 rounded-lg text-xs font-medium tabular-nums transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                  selected
                    ? "bg-primary text-white font-semibold"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                {String(m).padStart(2, "0")}
              </button>
            );
          })}
        </div>

        <div className="h-44 overflow-y-auto space-y-1 pl-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div className="sticky top-0 bg-white text-[10px] font-semibold uppercase tracking-wide text-slate-400 text-center py-1">
            AM/PM
          </div>
          {PERIODS.map((p) => {
            const selected = draft.period === p;
            return (
              <button
                key={p}
                type="button"
                onClick={() => handleSelectPeriod(p)}
                className={`w-full py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  selected
                    ? "bg-primary text-white"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                {p}
              </button>
            );
          })}
        </div>
      </div>

      {/* Action Footer: Now | OK */}
      <div className="flex items-center justify-between px-2.5 py-2 border-t border-slate-100 bg-slate-50/60">
        <button
          type="button"
          onClick={handleNow}
          className="px-2 py-1 rounded-md text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 transition-colors cursor-pointer"
        >
          Now
        </button>
        <button
          type="button"
          disabled={currentIsBlocked}
          onClick={handleConfirm}
          className="px-3 py-1 rounded-md text-xs font-semibold bg-primary hover:bg-primary-hover text-white transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        >
          OK
        </button>
      </div>
    </div>
  ) : null;

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-invalid={invalid || undefined}
        className={`w-full h-11 px-3 text-sm font-medium bg-white border rounded-xl flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed tabular-nums ${
          invalid
            ? "border-rose-400 text-rose-700 focus:border-rose-500 focus:ring-3 focus:ring-rose-500/15"
            : open
              ? "border-primary text-slate-900 ring-3 ring-primary/15"
              : "border-slate-200/90 text-slate-800 hover:border-slate-300"
        } focus:outline-none ${className}`}
      >
        <span className="truncate">{formatTime12h(value)}</span>
        <Clock size={14} className="text-slate-400 shrink-0" aria-hidden="true" />
      </button>

      {typeof document !== "undefined" && document.body
        ? createPortal(popoverNode, document.body)
        : popoverNode}
    </div>
  );
};

export default TimePicker;
