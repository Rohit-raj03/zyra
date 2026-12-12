import React, { useState, useMemo, useCallback } from "react";
import { BarChart3 } from "lucide-react";
import { Badge } from "../../../shared/components/ui/Badge.jsx";
import { SegmentedTabs } from "../../../shared/components/ui/SegmentedTabs.jsx";
import { calcPercent } from "../utils/dashboardMetrics.js";
import { isTaskCompleted } from "../../tasks/utils/taskHelpers.js";

const TIMEFRAME_TABS = ["Daily", "Weekly", "Monthly"];

function buildVelocityBuckets(mode, tasks = []) {
  const now = new Date();
  const buckets = [];

  if (mode === "Daily") {
    for (let i = 6; i >= 0; i--) {
      const start = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() - i
      );
      const end = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() - i + 1
      );
      buckets.push({
        label: start.toLocaleDateString("en-US", { weekday: "short" }),
        start,
        end,
        completed: 0,
        created: 0,
      });
    }
  } else if (mode === "Weekly") {
    for (let i = 5; i >= 0; i--) {
      const end = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1 - i * 7
      );
      const start = new Date(end.getTime() - 7 * 24 * 60 * 60 * 1000);
      buckets.push({
        label: i === 0 ? "This Wk" : `W-${i}`,
        start,
        end,
        completed: 0,
        created: 0,
      });
    }
  } else {
    for (let i = 5; i >= 0; i--) {
      const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
      buckets.push({
        label: start.toLocaleDateString("en-US", { month: "short" }),
        start,
        end,
        completed: 0,
        created: 0,
      });
    }
  }

  for (const task of tasks) {
    const createdRaw = task.createdAt || task.startDate || task.updatedAt;
    if (createdRaw) {
      const cd = new Date(createdRaw);
      if (!Number.isNaN(cd.getTime())) {
        const b = buckets.find((bk) => cd >= bk.start && cd < bk.end);
        if (b) b.created += 1;
      }
    }

    if (isTaskCompleted(task)) {
      const doneRaw = task.updatedAt || task.createdAt || task.dueDate;
      if (doneRaw) {
        const dd = new Date(doneRaw);
        if (!Number.isNaN(dd.getTime())) {
          const b = buckets.find((bk) => dd >= bk.start && dd < bk.end);
          if (b) b.completed += 1;
        }
      }
    }
  }

  return buckets;
}

/**
 * Modular Chart: Task Completion Velocity
 * Clean stacked bar chart comparing Completed (bg-primary) vs Pending & Overdue (bg-primary-subtle).
 */
export const CompletionVelocityChart = ({
  tasks = [],
  serverStats = null,
  taskDonePercent = null,
  loading = false,
}) => {
  const [activeTab, setActiveTab] = useState("Monthly");
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const completedCount = useMemo(
    () => (Array.isArray(tasks) ? tasks.filter(isTaskCompleted).length : 0),
    [tasks]
  );

  const computedDonePercent = useMemo(
    () =>
      taskDonePercent !== null && taskDonePercent !== undefined
        ? taskDonePercent
        : calcPercent(completedCount, tasks.length),
    [taskDonePercent, completedCount, tasks.length],
  );

  const { buckets, maxScale, yTicks } = useMemo(() => {
    const serverSeries = serverStats?.[activeTab];
    const rawBuckets =
      Array.isArray(serverSeries) && serverSeries.length > 0
        ? serverSeries
        : buildVelocityBuckets(activeTab, tasks);

    const normalized = rawBuckets.map((b) => {
      const completed = Math.max(0, Number(b.completed) || 0);
      const tracked = Math.max(completed, Number(b.created ?? b.active ?? 0));
      const pendingAndOverdue = Math.max(0, tracked - completed);
      const total = completed + pendingAndOverdue;
      return {
        label: b.label,
        completed,
        pendingAndOverdue,
        total,
      };
    });

    const highest = normalized.reduce((max, b) => Math.max(max, b.total), 0);
    const scaleTop = Math.max(4, Math.ceil(highest / 4) * 4);
    const step = scaleTop / 4;

    return {
      buckets: normalized,
      maxScale: scaleTop,
      yTicks: [scaleTop, step * 3, step * 2, step, 0],
    };
  }, [activeTab, serverStats, tasks]);

  const hasAnyActivity = useMemo(
    () => buckets.some((b) => b.total > 0),
    [buckets],
  );

  const handleClearHover = useCallback(() => {
    setHoveredIdx(null);
  }, []);

  return (
    <div className="bg-surface-card rounded-xl border border-border-default shadow-(--shadow-card) p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-primary-light text-primary flex items-center justify-center shrink-0">
            <BarChart3 size={16} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                Task Completion Velocity
              </h2>
              <Badge variant="success" className="text-[11px] tabular-nums">
                {computedDonePercent}% Done
              </Badge>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Completed vs. pending &amp; overdue tasks by timeframe
            </p>
          </div>
        </div>

        {/* Segmented Timeframe Switcher */}
        <SegmentedTabs
          tabs={TIMEFRAME_TABS}
          activeTab={activeTab}
          onChange={setActiveTab}
          ariaLabel="Completion velocity timeframe"
          fullWidthGrid={true}
        />
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-slate-500 mb-5">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-xs bg-primary inline-block" />
          Completed
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-xs bg-primary-subtle inline-block" />
          Pending &amp; Overdue
        </span>
      </div>

      {loading && !hasAnyActivity ? (
        <div
          className="h-56 flex items-end justify-between gap-4 px-8 pb-6 animate-pulse"
          aria-label="Loading completion velocity chart"
        >
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="flex-1 max-w-10 rounded-t-md bg-surface-subtle"
              style={{ height: `${35 + ((i * 19) % 55)}%` }}
            />
          ))}
        </div>
      ) : (
        <div className="relative h-56 flex">
          {/* Y-Axis Ticks */}
          <div className="w-7 pb-7 flex flex-col justify-between text-[11px] font-medium text-slate-400 text-right pr-2 select-none tabular-nums">
            {yTicks.map((tick, idx) => (
              <span key={`${maxScale}-${idx}`}>{tick}</span>
            ))}
          </div>

          {/* Plot Area */}
          <div className="relative flex-1 flex flex-col">
            <div className="relative flex-1">
              {/* Grid lines */}
              <div className="absolute inset-0 flex flex-col justify-between pointer-events-none">
                {yTicks.map((_, idx) => (
                  <div
                    key={idx}
                    className={`w-full border-t ${
                      idx === yTicks.length - 1
                        ? "border-border-default"
                        : "border-dashed border-slate-100"
                    }`}
                  />
                ))}
              </div>

              {/* Stacked Bars */}
              <div className="relative z-10 h-full flex items-end justify-around gap-2 sm:gap-4 px-2 sm:px-4">
                {buckets.map((bucket, idx) => {
                  const totalHeightPct =
                    maxScale > 0 ? (bucket.total / maxScale) * 100 : 0;
                  const completedPctOfBar =
                    bucket.total > 0
                      ? (bucket.completed / bucket.total) * 100
                      : 0;
                  const pendingPctOfBar =
                    bucket.total > 0 ? 100 - completedPctOfBar : 0;
                  const isHovered = hoveredIdx === idx;

                  return (
                    <div
                      key={`${activeTab}-${bucket.label}-${idx}`}
                      className="relative flex-1 max-w-12 h-full flex flex-col justify-end items-center group rounded-lg focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onMouseLeave={handleClearHover}
                      onFocus={() => setHoveredIdx(idx)}
                      onBlur={handleClearHover}
                      tabIndex={0}
                      title={`${bucket.label}: ${bucket.completed}/${bucket.total}`}
                      aria-label={`${bucket.label}: ${bucket.completed} of ${bucket.total} completed`}
                    >
                      {/* Hover Tooltip */}
                      {isHovered && (
                        <div className="absolute -top-8 left-1/2 -translate-x-1/2 z-20 px-2 py-1 rounded-md bg-slate-900 text-white text-[11px] font-medium whitespace-nowrap shadow-sm pointer-events-none tabular-nums">
                          {bucket.completed}/{bucket.total}
                        </div>
                      )}

                      {bucket.total > 0 ? (
                        <div
                          className="w-full max-w-8 sm:max-w-10 rounded-t-md overflow-hidden flex flex-col justify-end transition-all duration-300 group-hover:opacity-95"
                          style={{ height: `${Math.max(totalHeightPct, 6)}%` }}
                        >
                          {bucket.pendingAndOverdue > 0 && (
                            <div
                              className="w-full bg-primary-subtle transition-all duration-300"
                              style={{ height: `${pendingPctOfBar}%` }}
                            />
                          )}
                          {bucket.completed > 0 && (
                            <div
                              className="w-full bg-primary transition-all duration-300"
                              style={{ height: `${completedPctOfBar}%` }}
                            />
                          )}
                        </div>
                      ) : (
                        <div className="w-full max-w-8 sm:max-w-10 h-1 rounded-full bg-slate-100" />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* X-Axis Labels */}
            <div className="h-7 flex items-center justify-around gap-2 sm:gap-4 px-2 sm:px-4">
              {buckets.map((bucket, idx) => (
                <span
                  key={`lbl-${bucket.label}-${idx}`}
                  className="flex-1 max-w-12 text-center text-[11px] font-medium text-slate-500 truncate"
                >
                  {bucket.label}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CompletionVelocityChart;
