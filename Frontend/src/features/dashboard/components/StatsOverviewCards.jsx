import React, { useMemo, useCallback } from "react";
import {
  FolderKanban,
  ClipboardList,
  Clock3,
  AlertTriangle,
} from "lucide-react";
import { Badge } from "../../../shared/components/ui/Badge.jsx";
import { StatCard } from "./StatCard.jsx";
import { calcPercent } from "../utils/dashboardMetrics.js";

/**
 * Renders the segmented proportional status bar and color-coded dot legend
 * shared by Total Projects and Total Assigned KPI cards.
 */
const SegmentedStatusFooter = ({
  total = 0,
  doneCount = 0,
  activeCount = 0,
  overdueCount = 0,
  ariaLabel,
}) => {
  const segments = useMemo(
    () => [
      {
        key: "done",
        label: "done",
        count: doneCount,
        width: calcPercent(doneCount, total),
        colorClass: "bg-accent-emerald",
      },
      {
        key: "active",
        label: "active",
        count: activeCount,
        width: calcPercent(activeCount, total),
        colorClass: "bg-primary",
      },
      {
        key: "overdue",
        label: "overdue",
        count: overdueCount,
        width: calcPercent(overdueCount, total),
        colorClass: "bg-accent-rose",
      },
    ],
    [doneCount, activeCount, overdueCount, total],
  );

  return (
    <div className="space-y-2.5 w-full">
      <div
        className="h-2.5 w-full rounded-full bg-surface-subtle flex gap-1 overflow-hidden"
        aria-label={ariaLabel}
      >
        {segments.map((seg) =>
          seg.count > 0 ? (
            <div
              key={seg.key}
              className={`${seg.colorClass} h-full rounded-full transition-all duration-300`}
              style={{ width: `${seg.width}%` }}
              title={`${seg.count} ${seg.label}`}
            />
          ) : null,
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-slate-500 tabular-nums">
        {segments.map((seg) => (
          <span key={seg.key} className="inline-flex items-center gap-1.5">
            <span
              className={`h-2 w-2 rounded-full shrink-0 ${seg.colorClass}`}
              aria-hidden="true"
            />
            <span>
              {seg.count} {seg.label}
            </span>
          </span>
        ))}
      </div>
    </div>
  );
};

/**
 * Modular KPI Strip (4-card serial):
 * 1. Total Projects
 * 2. Total Assigned
 * 3. In Progress & Todo
 * 4. Overdue Tasks
 */
export const StatsOverviewCards = ({
  projectMetrics,
  taskMetrics,
  activeTaskFilter = "ALL",
  onSelectFilter,
  loading = false,
}) => {
  const {
    totalProjects = 0,
    completedProjects = 0,
    activeProjects = 0,
    overdueProjects = 0,
    projectDonePercent = 0,
  } = projectMetrics || {};

  const {
    totalTasks = 0,
    completedTasks = 0,
    inProgressAndTodoCount = 0,
    overdueCount = 0,
    dueTodayCount = 0,
    taskDonePercent = 0,
  } = taskMetrics || {};

  const handleSelectAll = useCallback(
    () => onSelectFilter?.("ALL"),
    [onSelectFilter],
  );
  const handleSelectInProgress = useCallback(
    () => onSelectFilter?.("IN_PROGRESS"),
    [onSelectFilter],
  );
  const handleSelectOverdue = useCallback(
    () => onSelectFilter?.("OVERDUE"),
    [onSelectFilter],
  );

  if (loading) {
    return (
      <div
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
        aria-label="Loading dashboard metrics"
      >
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="bg-surface-card border border-border-default rounded-xl p-4 sm:p-5 shadow-(--shadow-card) flex flex-col justify-between gap-4 animate-pulse"
          >
            {/* Row 1: Header */}
            <div className="flex items-center justify-between gap-3 w-full">
              <div className="h-3.5 w-24 rounded bg-surface-subtle" />
              <div className="h-10 w-10 rounded-xl bg-surface-subtle shrink-0" />
            </div>

            {/* Row 2: KPI + Right Ratio/Badge Stack */}
            {idx < 2 ? (
              <div className="flex items-end justify-between gap-3 w-full">
                <div className="h-8 w-14 rounded bg-surface-subtle" />
                <div className="flex flex-col items-end gap-1.5">
                  <div className="h-3 w-10 rounded bg-surface-subtle" />
                  <div className="h-5 w-16 rounded-full bg-surface-subtle" />
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-3 w-full">
                <div className="h-8 w-14 rounded bg-surface-subtle" />
                <div className="h-5 w-20 rounded-full bg-surface-subtle" />
              </div>
            )}

            {/* Row 3: Footer (Bar + Legend or Subtitle) */}
            {idx < 2 ? (
              <div className="space-y-2.5 w-full">
                <div className="h-2.5 w-full rounded-full bg-surface-subtle" />
                <div className="flex items-center gap-3">
                  <div className="h-3 w-12 rounded bg-surface-subtle" />
                  <div className="h-3 w-12 rounded bg-surface-subtle" />
                  <div className="h-3 w-14 rounded bg-surface-subtle" />
                </div>
              </div>
            ) : (
              <div className="h-4 w-36 rounded bg-surface-subtle" />
            )}
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {/* Card 1 — Total Projects */}
      <StatCard title="Total Projects" icon={FolderKanban} iconTone="primary">
        <div className="flex items-end justify-between gap-3">
          <span className="text-3xl font-bold text-slate-900 tabular-nums tracking-tight leading-none">
            {String(totalProjects).padStart(2, "0")}
          </span>
          <div className="flex flex-col items-end gap-1">
            <span className="text-xs font-semibold text-slate-500 tabular-nums">
              {completedProjects}/{totalProjects}
            </span>
            <Badge variant="primary" className="tabular-nums">
              {projectDonePercent}% done
            </Badge>
          </div>
        </div>

        <SegmentedStatusFooter
          total={totalProjects}
          doneCount={completedProjects}
          activeCount={activeProjects}
          overdueCount={overdueProjects}
          ariaLabel="Project status distribution"
        />
      </StatCard>

      {/* Card 2 — Total Assigned */}
      <StatCard
        title="Total Assigned"
        icon={ClipboardList}
        iconTone="primary"
        onClick={handleSelectAll}
        isActive={activeTaskFilter === "ALL"}
      >
        <div className="flex items-end justify-between gap-3 w-full">
          <span className="text-3xl font-bold text-slate-900 tabular-nums tracking-tight leading-none">
            {String(totalTasks).padStart(2, "0")}
          </span>
          <div className="flex flex-col items-end gap-1">
            <span className="text-xs font-semibold text-slate-500 tabular-nums">
              {completedTasks}/{totalTasks}
            </span>
            <Badge variant="primary" className="tabular-nums">
              {taskDonePercent}% done
            </Badge>
          </div>
        </div>

        <SegmentedStatusFooter
          total={totalTasks}
          doneCount={completedTasks}
          activeCount={inProgressAndTodoCount}
          overdueCount={overdueCount}
          ariaLabel="Assigned tasks status distribution"
        />
      </StatCard>

      {/* Card 3 — In Progress / Todo */}
      <StatCard
        title="In Progress / Todo"
        icon={Clock3}
        iconTone="primary"
        onClick={handleSelectInProgress}
        isActive={activeTaskFilter === "IN_PROGRESS"}
      >
        <div className="flex items-center justify-between gap-3 w-full">
          <span className="text-3xl font-bold text-slate-900 tabular-nums tracking-tight leading-none">
            {String(inProgressAndTodoCount).padStart(2, "0")}
          </span>
          <Badge variant="primary">On track</Badge>
        </div>

        <p className="text-xs font-medium text-slate-500 truncate tabular-nums">
          {dueTodayCount > 0
            ? `${dueTodayCount} due today · View active`
            : "Active non-overdue tasks"}
        </p>
      </StatCard>

      {/* Card 4 — Overdue */}
      <StatCard
        title="Overdue"
        icon={AlertTriangle}
        iconTone="rose"
        activeTone="rose"
        onClick={handleSelectOverdue}
        isActive={activeTaskFilter === "OVERDUE"}
      >
        <div className="flex items-center justify-between gap-3 w-full">
          <span className="text-3xl font-bold text-slate-900 tabular-nums tracking-tight leading-none">
            {String(overdueCount).padStart(2, "0")}
          </span>
          {overdueCount > 0 ? (
            <Badge variant="danger">Action needed</Badge>
          ) : (
            <Badge variant="default">On schedule</Badge>
          )}
        </div>

        <p className="text-xs font-medium text-slate-500 truncate">
          {overdueCount > 0
            ? "Past due date · Filter overdue"
            : "All deadlines on schedule"}
        </p>
      </StatCard>
    </div>
  );
};

export default StatsOverviewCards;
