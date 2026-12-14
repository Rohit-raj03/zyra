import React from 'react';
import { CheckSquare } from 'lucide-react';
import { TaskCard } from './TaskCard.jsx';
import { EmptyState } from '../../../shared/components/ui/EmptyState.jsx';

export const TaskList = ({
  tasks = [],
  viewMode = "grid",
  loading = false,
  onTaskClick,
}) => {
  if (loading) {
    if (viewMode === "list") {
      return (
        <div className="space-y-2.5">
          {Array.from({ length: 9 }).map((_, idx) => (
            <div
              key={idx}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 p-4 rounded-xl bg-surface-card border border-border-default shadow-(--shadow-card) animate-pulse"
            >
              {/* Left: Status Icon + Title & Metadata Skeleton */}
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="w-8 h-8 rounded-lg bg-surface-subtle shrink-0" />
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex items-center gap-2">
                    <div className="h-4 w-44 sm:w-64 max-w-full rounded bg-surface-subtle" />
                    <div className="hidden md:block h-4 w-24 rounded-full bg-surface-subtle shrink-0" />
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="h-3 w-20 rounded bg-surface-subtle" />
                    <div className="h-3 w-10 rounded bg-surface-subtle" />
                    <div className="hidden lg:block h-4 w-14 rounded-md bg-surface-subtle" />
                  </div>
                </div>
              </div>

              {/* Right: Priority, Status, Avatars & Chevron Skeleton */}
              <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-border-subtle">
                <div className="flex items-center gap-2">
                  <div className="w-20 flex justify-start sm:justify-center">
                    <div className="h-5 w-14 rounded-full bg-surface-subtle" />
                  </div>
                  <div className="w-24 flex justify-start sm:justify-center">
                    <div className="h-5 w-18 rounded-full bg-surface-subtle" />
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="w-16 flex items-center justify-end -space-x-1.5">
                    <div className="h-6 w-6 rounded-full bg-surface-subtle ring-2 ring-white" />
                    <div className="h-6 w-6 rounded-full bg-surface-subtle ring-2 ring-white" />
                  </div>
                  <div className="h-4 w-4 rounded bg-surface-subtle shrink-0" />
                </div>
              </div>
            </div>
          ))}
        </div>
      );
    }

    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
        {Array.from({ length: 9 }).map((_, idx) => (
          <div
            key={idx}
            className="p-5 bg-surface-card rounded-xl border border-border-default shadow-(--shadow-card) animate-pulse space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="h-5 w-28 rounded-full bg-surface-subtle" />
              <div className="h-5 w-20 rounded-full bg-surface-subtle" />
            </div>
            <div className="space-y-2">
              <div className="h-4 w-3/4 rounded bg-surface-subtle" />
              <div className="h-3 w-full rounded bg-surface-subtle" />
            </div>
            <div className="pt-3.5 border-t border-border-subtle flex items-center justify-between">
              <div className="h-3 w-24 rounded bg-surface-subtle" />
              <div className="h-6 w-14 rounded-full bg-surface-subtle" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (tasks.length === 0) {
    return (
      <EmptyState
        icon={CheckSquare}
        title="No tasks found"
        description="Try changing filters or add a new task to your workspace."
      />
    );
  }

  if (viewMode === "list") {
    return (
      <div className="space-y-2.5">
        {tasks.map((task) => (
          <TaskCard
            key={task.id || task._id}
            task={task}
            viewMode="list"
            onClick={() => onTaskClick?.(task)}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
      {tasks.map((task) => (
        <TaskCard
          key={task.id || task._id}
          task={task}
          viewMode="grid"
          onClick={() => onTaskClick?.(task)}
        />
      ))}
    </div>
  );
};

export default TaskList;
