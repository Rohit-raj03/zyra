import React, { useRef, useState, useEffect } from "react";
import { Check, AlertCircle } from "lucide-react";
import { Avatar } from "../../../shared/components/ui/Avatar.jsx";
import { normalizeTaskStatus, isTaskOverdue, hexToRgb } from "../utils/timelineColors.js";

/**
 * Feature Component: TimelineTaskBar
 * Layer: features/timeline/components/
 * Responsibility: 32px progress-filled Gantt task bar with low-opacity base background,
 * proportional .task-bar-fill completion overlay, responsive avatar/title/% badge,
 * overdue red border highlight, and milestone diamond rendering.
 */
export const TimelineTaskBar = React.memo(function TimelineTaskBar({
  task,
  colorTokens,
  projectName,
  viewMode = "Day",
  onClick,
  onHoverStart,
  onHoverEnd,
}) {
  const barRef = useRef(null);
  const [barWidthPx, setBarWidthPx] = useState(120);

  useEffect(() => {
    const el = barRef.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const updateWidth = () => {
      if (el) setBarWidthPx(el.getBoundingClientRect().width);
    };
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, [task.leftPercent, task.widthPercent]);

  const subtasks = task.subtasks || [];
  const completedSubtasks = subtasks.filter((s) => s.completed).length;
  const normStatus = normalizeTaskStatus(task.status);
  const isCompleted = normStatus === "COMPLETED";
  const isOverdue = !isCompleted && isTaskOverdue(task);

  const progress =
    typeof task.progress === "number" && (subtasks.length > 0 || task.progress > 0)
      ? Math.max(0, Math.min(100, Math.round(task.progress)))
      : subtasks.length > 0
      ? Math.round((completedSubtasks / subtasks.length) * 100)
      : isCompleted
      ? 100
      : normStatus === "IN_REVIEW"
      ? 75
      : normStatus === "IN_PROGRESS"
      ? 50
      : 0;

  const assignees =
    Array.isArray(task.assignees) && task.assignees.length > 0
      ? task.assignees
      : task.assignedTo
      ? [{ name: task.assignedTo }]
      : [];
  const primaryAssignee = assignees[0];

  const handleMouseEnter = () => {
    if (barRef.current) {
      const rect = barRef.current.getBoundingClientRect();
      onHoverStart?.(task, colorTokens, projectName, rect);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onClick?.(task);
    }
  };

  const { r, g, b } = hexToRgb(colorTokens?.primary || "#3f96fd");
  const isMilestone =
    Boolean(task.isMilestone) ||
    (Boolean(task.isSingleDay) && !task.isAllDay && viewMode !== "Day");

  // Milestone Diamond Treatment
  if (isMilestone && viewMode !== "Day") {
    return (
      <div
        ref={barRef}
        role="button"
        tabIndex={0}
        aria-label={`Milestone: ${task.title}, Project: ${projectName}, Status: ${task.status}`}
        onClick={(e) => {
          e.stopPropagation();
          onClick?.(task);
        }}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={onHoverEnd}
        onFocus={handleMouseEnter}
        onBlur={onHoverEnd}
        onKeyDown={handleKeyDown}
        style={{ left: `${task.leftPercent}%` }}
        className="absolute top-1/2 -translate-y-1/2 -ml-2 flex items-center gap-2 cursor-pointer z-10 hover:z-20 group focus-visible:outline-none"
      >
        <div
          style={{
            width: "15px",
            height: "15px",
            backgroundColor: isCompleted ? "#10b981" : colorTokens.primary,
            border: isOverdue ? "1.5px solid #EF4444" : "2px solid #FFFFFF",
          }}
          className="rotate-45 rounded-[3px] shadow-sm transition-transform group-hover:scale-115 shrink-0"
        />
        <span className="text-[11px] font-semibold text-slate-700 bg-white/90 px-1.5 py-0.5 rounded border border-slate-200/80 shadow-2xs truncate max-w-36 hidden sm:inline-block">
          {task.title}
        </span>
      </div>
    );
  }

  // Standard 32px Progress-Filled Task Bar
  const showAvatar = barWidthPx > 42 && Boolean(primaryAssignee);
  const showTitle = barWidthPx > 56;
  const showPercent = barWidthPx > 95;

  return (
    <div
      ref={barRef}
      role="button"
      tabIndex={0}
      aria-label={`Task: ${task.title}, Project: ${projectName}, Status: ${task.status}, Progress: ${progress}%`}
      onClick={(e) => {
        e.stopPropagation();
        onClick?.(task);
      }}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={onHoverEnd}
      onFocus={handleMouseEnter}
      onBlur={onHoverEnd}
      onKeyDown={handleKeyDown}
      style={{
        left: `${task.leftPercent}%`,
        width: `${task.widthPercent}%`,
        minWidth: "28px",
        height: "32px",
        top: "50%",
        transform: "translateY(-50%)",
        backgroundColor: `rgba(${r}, ${g}, ${b}, 0.11)`,
        backgroundImage:
          viewMode === "Day" && task.isAllDay
            ? "repeating-linear-gradient(-45deg, transparent, transparent 6px, rgba(255,255,255,0.5) 6px, rgba(255,255,255,0.5) 12px)"
            : undefined,
        border: isOverdue
          ? "1.5px solid #EF4444"
          : `1px solid rgba(${r}, ${g}, ${b}, 0.35)`,
      }}
      className="absolute rounded-[7px] cursor-pointer select-none px-2.5 flex items-center justify-between gap-1.5 overflow-hidden transition-all duration-150 hover:scale-[1.015] hover:shadow-md focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30 group z-10 hover:z-20"
    >
      {/* Proportional Progress Fill Overlay */}
      <div
        className="task-bar-fill absolute inset-y-0 left-0 pointer-events-none transition-all duration-300"
        style={{
          width: `${progress}%`,
          backgroundColor: `rgba(${r}, ${g}, ${b}, 0.28)`,
        }}
      />

      {/* Left: Assignee Avatar / Status Icon + Title */}
      <div className="relative z-10 flex items-center gap-1.5 min-w-0 flex-1 pointer-events-none">
        {showAvatar && (
          <Avatar
            src={primaryAssignee.avatar}
            name={primaryAssignee.name}
            size="xxs"
            className="w-5 h-5 text-[9px] shrink-0 ring-1 ring-white/90"
          />
        )}

        {!showAvatar && isCompleted && (
          <Check size={12} className="shrink-0 text-emerald-700 stroke-[2.5]" />
        )}

        {isOverdue && (
          <AlertCircle size={12} className="shrink-0 text-rose-600" />
        )}

        {showTitle && (
          <p
            className={`text-[11px] font-semibold truncate tracking-tight text-slate-900 ${
              isCompleted ? "line-through opacity-75" : ""
            }`}
          >
            {task.title}
          </p>
        )}
      </div>

      {/* Right: All-day pill (Day view) + Completion % Badge */}
      <div className="relative z-10 flex items-center gap-1.5 shrink-0 pointer-events-none">
        {viewMode === "Day" && task.isAllDay && barWidthPx > 140 && (
          <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-white/75 text-slate-700">
            All day
          </span>
        )}
        {showPercent && (
          <span className="text-[10px] font-bold text-slate-700 tabular-nums">
            {progress}%
          </span>
        )}
      </div>
    </div>
  );
});

export default TimelineTaskBar;
