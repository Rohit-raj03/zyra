import React from "react";
import {
  Calendar,
  Paperclip,
  ListChecks,
  CheckCircle2,
  CircleDot,
  Clock,
  ChevronRight,
} from "lucide-react";
import { Badge } from "../../../shared/components/ui/Badge.jsx";
import { Avatar } from "../../../shared/components/ui/Avatar.jsx";
import {
  getStatusBadgeVariant,
  getPriorityBadgeVariant,
  isTaskCompleted,
} from "../utils/taskHelpers.js";
import { formatDate } from "../../../shared/utils/formatDate.js";

/**
 * Feature Component: TaskCard
 * Layer: features/tasks/components/
 * Responsibility: Displays single task summary in Grid or List layout with status, priority, assignee avatars, subtask counters, and tags.
 */
export const TaskCard = ({ task, viewMode = "grid", onClick }) => {
  const completedSubtasks =
    task.subtasks?.filter((s) => s.completed).length || 0;
  const totalSubtasks = task.subtasks?.length || 0;
  const isIndividual =
    task.isIndividual ||
    (!task.project && !task.projectId) ||
    task.projectName === "Individual Task";

  const statusLabel = task.status?.replace("_", " ") || "TO DO";
  const isDone = isTaskCompleted(task);
  const rawStatus = (task.status || "TODO").toUpperCase();
  const StatusIcon = isDone
    ? CheckCircle2
    : rawStatus === "IN_PROGRESS" || rawStatus === "IN_REVIEW"
      ? CircleDot
      : Clock;
  const statusIconClass = isDone
    ? "bg-emerald-50 text-emerald-600 border-emerald-200/70"
    : rawStatus === "IN_PROGRESS" || rawStatus === "IN_REVIEW"
      ? "bg-primary-light text-primary border-primary-subtle"
      : "bg-surface-subtle text-slate-500 border-border-default";

  const handleKeyDown = (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onClick?.(e);
    }
  };

  const renderAssignees = () =>
    task.assignees && task.assignees.length > 0 ? (
      <div className="flex -space-x-1.5 overflow-hidden">
        {task.assignees.slice(0, 3).map((u) => (
          <Avatar
            key={u.id || u._id}
            src={u.avatar}
            name={u.name}
            size="xs"
            className="ring-2 ring-white"
          />
        ))}
        {task.assignees.length > 3 && (
          <span className="flex items-center justify-center h-6 w-6 rounded-full bg-surface-subtle text-[10px] font-bold text-slate-600 ring-2 ring-white">
            +{task.assignees.length - 3}
          </span>
        )}
      </div>
    ) : (
      <span className="text-xs font-medium text-slate-500 truncate max-w-28">
        {task.assignedTo || "Unassigned"}
      </span>
    );

  if (viewMode === "list") {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={onClick}
        onKeyDown={handleKeyDown}
        className="w-full max-w-full min-w-0 box-border flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 p-4 rounded-xl bg-surface-card border border-border-default shadow-(--shadow-card) hover:border-primary/40 hover:bg-surface-input/60 transition-all duration-150 ease-out cursor-pointer group focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
      >
        {/* Left: Status Icon + Title + Metadata */}
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <span
            className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${statusIconClass}`}
            aria-hidden="true"
          >
            <StatusIcon size={15} strokeWidth={2} />
          </span>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <h4 className="text-sm font-semibold text-slate-900 truncate group-hover:text-primary transition-colors">
                {task.title}
              </h4>
              {isIndividual ? (
                <span className="hidden md:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-primary-light text-primary border border-primary-subtle shrink-0">
                  Self / Individual
                </span>
              ) : (
                task.projectName && (
                  <span
                    className="hidden md:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-surface-subtle text-slate-600 border border-border-default/70 max-w-36 truncate shrink-0"
                    title={task.projectName}
                  >
                    {task.projectName}
                  </span>
                )
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1 whitespace-nowrap">
                <Calendar size={12} />
                <span>{formatDate(task.dueDate)}</span>
              </span>

              {totalSubtasks > 0 && (
                <span className="inline-flex items-center gap-1 tabular-nums whitespace-nowrap">
                  <ListChecks size={12} />
                  <span>
                    {completedSubtasks}/{totalSubtasks}
                  </span>
                </span>
              )}

              {task.attachments?.length > 0 && (
                <span className="inline-flex items-center gap-1 tabular-nums whitespace-nowrap">
                  <Paperclip size={12} />
                  <span>{task.attachments.length}</span>
                </span>
              )}

              {task.tags?.length > 0 && (
                <span className="hidden lg:inline-flex items-center gap-1 text-[11px] text-slate-500 truncate">
                  {task.tags.slice(0, 2).map((tag) => (
                    <span
                      key={tag}
                      className="px-1.5 py-0.5 rounded-md bg-surface-subtle border border-border-default/60 text-[10px] font-semibold text-slate-600"
                    >
                      #{tag}
                    </span>
                  ))}
                  {task.tags.length > 2 && (
                    <span className="text-[10px] font-semibold text-slate-400">
                      +{task.tags.length - 2}
                    </span>
                  )}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Right: Priority, Status, Assignees, Chevron */}
        <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-border-subtle">
          <div className="flex items-center gap-2">
            <div className="w-20 flex justify-start sm:justify-center">
              <Badge variant={getPriorityBadgeVariant(task.priority)}>
                {task.priority}
              </Badge>
            </div>
            <div className="min-w-28 flex justify-start sm:justify-center">
              <Badge variant={getStatusBadgeVariant(task.status)}>
                {statusLabel}
              </Badge>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="w-16 flex items-center justify-end">
              {renderAssignees()}
            </div>
            <ChevronRight
              size={16}
              className="text-slate-300 group-hover:text-primary group-hover:translate-x-0.5 transition-all shrink-0"
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={handleKeyDown}
      className="w-full max-w-full min-w-0 box-border p-5 bg-surface-card rounded-xl border border-border-default shadow-(--shadow-card) hover:border-primary/40 hover:shadow-(--shadow-card-hover) transition-all duration-150 ease-out cursor-pointer group flex flex-col justify-between focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
    >
      <div>
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            <Badge variant={getPriorityBadgeVariant(task.priority)}>
              {task.priority}
            </Badge>
            {isIndividual ? (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-primary-light text-primary border border-primary-subtle">
                Self / Individual
              </span>
            ) : (
              task.projectName && (
                <span
                  className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-surface-subtle text-slate-600 border border-border-default/70 max-w-32.5 truncate"
                  title={task.projectName}
                >
                  {task.projectName}
                </span>
              )
            )}
          </div>
          <Badge variant={getStatusBadgeVariant(task.status)}>
            {statusLabel}
          </Badge>
        </div>

        <h4 className="text-sm font-semibold text-slate-900 group-hover:text-primary transition-colors line-clamp-1">
          {task.title}
        </h4>
        <p className="text-xs text-slate-500 mt-1.5 line-clamp-2 leading-relaxed">
          {task.description || "No description provided."}
        </p>

        {/* Tags */}
        {task.tags && task.tags.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-3">
            {task.tags.slice(0, 3).map((tag) => (
              <span
                key={tag}
                className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-surface-subtle text-slate-600 border border-border-default/60"
              >
                #{tag}
              </span>
            ))}
            {task.tags.length > 3 && (
              <span className="text-[10px] font-semibold text-slate-400">
                +{task.tags.length - 3}
              </span>
            )}
          </div>
        )}
      </div>

      <div className="mt-4 pt-3.5 border-t border-border-subtle flex items-center justify-between text-xs text-slate-500">
        <div className="flex items-center gap-3 tabular-nums">
          <div className="flex items-center gap-1">
            <Calendar size={13} />
            <span>{formatDate(task.dueDate)}</span>
          </div>

          {totalSubtasks > 0 && (
            <div className="flex items-center gap-1">
              <ListChecks size={13} />
              <span>
                {completedSubtasks}/{totalSubtasks}
              </span>
            </div>
          )}

          {task.attachments?.length > 0 && (
            <div className="flex items-center gap-1">
              <Paperclip size={13} />
              <span>{task.attachments.length}</span>
            </div>
          )}
        </div>

        {/* Assignees Avatars or text */}
        <div className="flex items-center">{renderAssignees()}</div>
      </div>
    </div>
  );
};
