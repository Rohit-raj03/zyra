import React, { useState, useMemo, useCallback } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  CircleDot,
  Clock,
  FolderKanban,
  ListChecks,
} from "lucide-react";
import { Avatar } from "../../../shared/components/ui/Avatar.jsx";
import { Badge } from "../../../shared/components/ui/Badge.jsx";
import { Pagination } from "../../../shared/components/ui/Pagination.jsx";
import { SegmentedTabs } from "../../../shared/components/ui/SegmentedTabs.jsx";
import {
  formatDate,
  formatDateForInput,
} from "../../../shared/utils/formatDate.js";
import { isTaskCompleted } from "../../tasks/utils/taskHelpers.js";
import { isTaskOverdue } from "../utils/dashboardMetrics.js";

const PAGE_SIZE = 6;

const getPriorityBadgeVariant = (priority) => {
  switch ((priority || "LOW").toUpperCase()) {
    case "URGENT":
      return "danger";
    case "HIGH":
      return "warning";
    case "MEDIUM":
      return "primary";
    default:
      return "default";
  }
};

/**
 * Modular List: Assigned & Recent Tasks
 * Interactive filter pills with live counts, aligned row columns, progress bar, and shared pagination.
 */
export const AssignedTasksList = ({
  categorized = {},
  activeFilter = "ALL",
  selectedTaskId = null,
  onFilterChange,
  onTaskClick,
  loading = false,
}) => {
  const [page, setPage] = useState(1);
  const [prevFilter, setPrevFilter] = useState(activeFilter);
  const todayStr = useMemo(() => formatDateForInput(new Date()), []);

  if (activeFilter !== prevFilter) {
    setPrevFilter(activeFilter);
    setPage(1);
  }

  const handleFilterChange = useCallback(
    (nextFilter) => {
      setPage(1);
      onFilterChange?.(nextFilter);
    },
    [onFilterChange],
  );

  const filterTabs = useMemo(
    () => [
      { id: "ALL", label: "All Mine", count: categorized.ALL?.length ?? 0 },
      {
        id: "IN_PROGRESS",
        label: "In Progress",
        count: categorized.IN_PROGRESS?.length ?? 0,
      },
      {
        id: "OVERDUE",
        label: "Overdue",
        count: categorized.OVERDUE?.length ?? 0,
      },
      {
        id: "DUE_TODAY",
        label: "Due Today",
        count: categorized.DUE_TODAY?.length ?? 0,
      },
      {
        id: "COMPLETED",
        label: "Completed",
        count: categorized.COMPLETED?.length ?? 0,
      },
    ],
    [categorized],
  );

  const displayedTasks = useMemo(
    () => categorized[activeFilter] || categorized.ALL || [],
    [categorized, activeFilter],
  );
  const totalPages = useMemo(
    () => Math.max(1, Math.ceil(displayedTasks.length / PAGE_SIZE)),
    [displayedTasks.length],
  );
  const safePage = Math.min(page, totalPages);
  const paginatedTasks = useMemo(
    () =>
      displayedTasks.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [displayedTasks, safePage],
  );

  return (
    <div className="bg-surface-card rounded-xl border border-border-default shadow-(--shadow-card) p-5 sm:p-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-5">
        <div className="flex items-center gap-2.5 shrink-0">
          <h2 className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
            Assigned &amp; Recent Tasks
          </h2>
          <span className="inline-flex items-center justify-center rounded-lg bg-surface-subtle border border-border-default/80 px-2 py-0.5 text-xs font-bold tabular-nums text-slate-600">
            {displayedTasks.length}
          </span>
        </div>

        {/* Compact Zero-Shift Segmented Filter Bar */}
        <SegmentedTabs
          tabs={filterTabs}
          activeTab={activeFilter}
          onChange={handleFilterChange}
          ariaLabel="Filter personal tasks"
          className="w-fit lg:ml-auto"
        />
      </div>

      {loading && displayedTasks.length === 0 ? (
        <div
          className="space-y-2.5 animate-pulse"
          aria-label="Loading assigned tasks"
        >
          {Array.from({ length: PAGE_SIZE }).map((_, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between gap-4 py-3 px-4 rounded-xl border border-border-default/70 bg-surface-input/70"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="h-8 w-8 rounded-lg bg-surface-subtle shrink-0" />
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="h-4 w-44 max-w-full rounded bg-surface-subtle" />
                  <div className="h-3 w-56 max-w-full rounded bg-surface-subtle" />
                </div>
              </div>
              <div className="hidden sm:flex items-center gap-3 shrink-0">
                <div className="h-5 w-16 rounded-full bg-surface-subtle" />
                <div className="h-5 w-20 rounded-full bg-surface-subtle" />
                <div className="hidden md:block h-3 w-20 rounded bg-surface-subtle" />
                <div className="h-6 w-6 rounded-full bg-surface-subtle" />
              </div>
            </div>
          ))}
        </div>
      ) : paginatedTasks.length > 0 ? (
        <div className="space-y-2.5">
          {paginatedTasks.map((t) => {
            const taskId = t.id || t._id;
            const isDone = isTaskCompleted(t);
            const overdue = isTaskOverdue(t, todayStr);
            const subtasks = Array.isArray(t.subtasks) ? t.subtasks : [];
            const completedSubtasks = subtasks.filter(
              (s) => s.completed,
            ).length;
            const progress =
              t.progress !== undefined && t.progress !== null
                ? Number(t.progress)
                : isDone
                  ? 100
                  : subtasks.length > 0
                    ? Math.round((completedSubtasks / subtasks.length) * 100)
                    : 0;

            const rawStatus = (t.status || "TODO").toUpperCase();
            const statusLabel = isDone
              ? "Done"
              : overdue
                ? "Overdue"
                : rawStatus === "IN_PROGRESS" || rawStatus === "IN PROGRESS"
                  ? "In Progress"
                  : rawStatus === "IN_REVIEW"
                    ? "In Review"
                    : "Todo";

            const StatusIcon = isDone
              ? CheckCircle2
              : overdue
                ? AlertCircle
                : statusLabel === "In Progress" || statusLabel === "In Review"
                  ? CircleDot
                  : Clock;

            const statusIconClass = isDone
              ? "bg-emerald-50 text-emerald-600 border-emerald-200/70"
              : overdue
                ? "bg-rose-50 text-accent-rose border-rose-200/70"
                : statusLabel === "In Progress" || statusLabel === "In Review"
                  ? "bg-primary-light text-primary border-primary-subtle"
                  : "bg-surface-subtle text-slate-500 border-border-default";

            const statusBadgeVariant = isDone
              ? "success"
              : overdue
                ? "danger"
                : statusLabel === "In Progress" || statusLabel === "In Review"
                  ? "primary"
                  : "default";

            const progressBarColor =
              progress >= 100 ? "bg-accent-emerald" : "bg-primary";

            const priorityLabel = (t.priority || "LOW").toUpperCase();
            const isSelected = Boolean(
              selectedTaskId &&
              taskId &&
              String(selectedTaskId) === String(taskId),
            );

            const projectTitle =
              t.projectName ||
              (typeof t.project === "object" ? t.project?.name : null) ||
              "Individual Task";

            return (
              <div
                key={taskId}
                role="button"
                tabIndex={0}
                onClick={() => taskId && onTaskClick?.(t)}
                onKeyDown={(e) => {
                  if ((e.key === "Enter" || e.key === " ") && taskId) {
                    e.preventDefault();
                    onTaskClick?.(t);
                  }
                }}
                className={`flex items-center justify-between gap-4 py-3 px-4 rounded-xl border transition-all duration-150 cursor-pointer group focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30 ${
                  isSelected
                    ? "border-primary bg-primary-light/25"
                    : "border-border-default bg-surface-card hover:border-primary/40 hover:bg-surface-input/70"
                }`}
              >
                {/* Left Side: Status Icon + Single-line Title & Metadata Stack */}
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <span
                    className={`h-8 w-8 rounded-lg border flex items-center justify-center shrink-0 ${statusIconClass}`}
                    title={statusLabel}
                    aria-hidden="true"
                  >
                    <StatusIcon size={15} strokeWidth={2} />
                  </span>

                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-semibold text-slate-900 truncate group-hover:text-primary-hover transition-colors">
                      {t.title}
                    </h3>

                    <div className="flex items-center gap-3 mt-1 text-xs text-slate-500 min-w-0">
                      <span className="inline-flex items-center gap-1 truncate min-w-0">
                        <FolderKanban
                          size={12}
                          className="text-primary shrink-0"
                        />
                        <span className="truncate">{projectTitle}</span>
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 shrink-0 whitespace-nowrap ${
                          overdue
                            ? "text-accent-rose font-semibold"
                            : "text-slate-500"
                        }`}
                      >
                        <Clock size={12} />
                        {t.dueDate
                          ? formatDate(t.dueDate)
                          : t.startDate
                            ? formatDate(t.startDate)
                            : "No due date"}
                      </span>
                      {subtasks.length > 0 && (
                        <span className="inline-flex items-center gap-1 shrink-0 text-slate-500 tabular-nums whitespace-nowrap">
                          <ListChecks size={12} />
                          {completedSubtasks}/{subtasks.length}
                        </span>
                      )}
                    </div>

                    <div className="flex sm:hidden items-center gap-1.5 mt-2">
                      <Badge
                        variant={getPriorityBadgeVariant(priorityLabel)}
                        className="text-[10px] font-bold uppercase px-2 py-0.5 whitespace-nowrap"
                      >
                        {priorityLabel}
                      </Badge>
                      <Badge
                        variant={statusBadgeVariant}
                        className="text-[10px] px-2 py-0.5 whitespace-nowrap"
                      >
                        {statusLabel}
                      </Badge>
                    </div>
                  </div>
                </div>

                {/* Right Fixed-Width Columns */}
                <div className="flex items-center gap-3 shrink-0">
                  {/* Priority Column */}
                  <div className="hidden sm:flex w-20 justify-center shrink-0">
                    <Badge
                      variant={getPriorityBadgeVariant(priorityLabel)}
                      className="text-[11px] font-bold uppercase whitespace-nowrap"
                    >
                      {priorityLabel}
                    </Badge>
                  </div>

                  {/* Status Column */}
                  <div className="hidden sm:flex w-24 justify-center shrink-0">
                    <Badge
                      variant={statusBadgeVariant}
                      className="text-[11px] whitespace-nowrap"
                    >
                      {statusLabel}
                    </Badge>
                  </div>

                  {/* Progress Column */}
                  <div className="hidden md:flex w-24 flex-col items-end gap-1 shrink-0">
                    <span className="text-[11px] font-semibold text-slate-600 tabular-nums leading-none">
                      {Math.min(100, Math.max(0, progress))}%
                    </span>
                    <div className="w-full bg-surface-subtle rounded-full h-1.5 overflow-hidden">
                      <div
                        className={`${progressBarColor} h-full rounded-full transition-all duration-300`}
                        style={{
                          width: `${Math.min(100, Math.max(0, progress))}%`,
                        }}
                      />
                    </div>
                  </div>

                  {/* Fixed-width Avatar Slot */}
                  <div className="hidden sm:flex w-12 items-center justify-end -space-x-2 shrink-0">
                    {Array.isArray(t.assignees) &&
                      t.assignees
                        .slice(0, 2)
                        .map((a, i) => (
                          <Avatar
                            key={
                              a.id ||
                              a._id ||
                              a.email ||
                              `assignee-${a.name || i}`
                            }
                            src={a.avatar}
                            name={a.name}
                            email={a.email}
                            size="xs"
                            className="ring-2 ring-white"
                          />
                        ))}
                  </div>

                  {/* Chevron Icon */}
                  <div className="w-4 flex items-center justify-end shrink-0">
                    <ChevronRight
                      size={16}
                      className={`transition-colors duration-150 ${
                        isSelected
                          ? "text-primary"
                          : "text-slate-300 group-hover:text-primary"
                      }`}
                    />
                  </div>
                </div>
              </div>
            );
          })}

          {totalPages > 1 && (
            <Pagination
              currentPage={safePage}
              totalPages={totalPages}
              onPageChange={setPage}
              className="mt-2"
            />
          )}
        </div>
      ) : (
        <div className="p-6 text-center rounded-xl border border-dashed border-border-default bg-surface-input/60">
          <p className="text-xs font-semibold text-slate-600">
            {activeFilter === "DUE_TODAY"
              ? "No personal tasks due today."
              : activeFilter === "OVERDUE"
                ? "No overdue tasks right now."
                : activeFilter === "IN_PROGRESS"
                  ? "No active in-progress or todo tasks."
                  : activeFilter === "COMPLETED"
                    ? "No completed personal tasks yet."
                    : "No tasks assigned to or created by you yet."}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">
            Create a personal task from the panel on the right or check another
            filter.
          </p>
        </div>
      )}
    </div>
  );
};

export default AssignedTasksList;
