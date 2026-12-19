import React, { useMemo } from "react";
import { Flag, CheckCircle2, Clock, Zap } from "lucide-react";
import { formatDateForInput } from "../../../shared/utils/formatDate.js";

/**
 * Feature Component: TimelineSummaryCards
 * Layer: features/timeline/components/
 * Responsibility: Displays live metrics and status KPIs for projects and tasks on the timeline,
 * aligned with the Dashboard KPI card layout and semantic token system.
 */
export const TimelineSummaryCards = ({ tasks = [], projects = [] }) => {
  const stats = useMemo(() => {
    // 1. Active Projects
    const activeProjectsCount = projects.filter((p) => {
      const st = (p.status || "").toUpperCase();
      return st === "ACTIVE" || st === "IN_PROGRESS" || st === "PLANNING";
    }).length;

    // 2. Completed deliverables
    const totalTasksCount = tasks.length;
    const completedTasksCount = tasks.filter((t) => {
      const st = (t.status || "").toUpperCase();
      return st === "COMPLETED" || st === "DONE";
    }).length;
    const completionRate =
      totalTasksCount > 0
        ? Math.round((completedTasksCount / totalTasksCount) * 100)
        : 0;

    // 3. Upcoming Milestones / Deadlines in next 7 days (inclusive of today)
    const now = new Date();
    const todayStr = formatDateForInput(now);
    const in7DaysStr = formatDateForInput(
      new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)
    );
    const upcomingCount = tasks.filter((t) => {
      if (!t.dueDate) return false;
      const dueStr = formatDateForInput(t.dueDate);
      if (!dueStr) return false;
      const st = (t.status || "").toUpperCase();
      const notDone = st !== "COMPLETED" && st !== "DONE";
      return notDone && dueStr >= todayStr && dueStr <= in7DaysStr;
    }).length;

    // 4. In Progress / In Review tasks
    const inProgressCount = tasks.filter((t) => {
      const st = (t.status || "").toUpperCase();
      return st === "IN_PROGRESS" || st === "IN_REVIEW" || st === "REVIEW";
    }).length;

    return [
      {
        label: "Active Projects",
        value: String(activeProjectsCount).padStart(2, "0"),
        subtext: `${projects.length} total registered initiatives`,
        badge: null,
        icon: Zap,
        iconClass: "text-primary group-hover:border-primary/35",
      },
      {
        label: "Deliverables Completed",
        value: `${completedTasksCount} / ${totalTasksCount}`,
        subtext: "Overall deliverable progress",
        badge: `${completionRate}% done`,
        badgeClass: "bg-[#dcfce7] text-[#059669]",
        icon: CheckCircle2,
        iconClass: "text-[#10b981] group-hover:border-emerald-500/35",
      },
      {
        label: "Due Next 7 Days",
        value: String(upcomingCount).padStart(2, "0"),
        subtext:
          upcomingCount > 0
            ? "Upcoming milestone deadlines"
            : "No urgent deadlines this week",
        badge: null,
        icon: Flag,
        iconClass: "text-[#8b5cf6] group-hover:border-violet-500/35",
      },
      {
        label: "Tasks In Progress",
        value: String(inProgressCount).padStart(2, "0"),
        subtext: "Currently in active development",
        badge: null,
        icon: Clock,
        iconClass: "text-[#06b6d4] group-hover:border-cyan-500/35",
      },
    ];
  }, [tasks, projects]);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {stats.map((s) => {
        const Icon = s.icon;
        return (
          <div
            key={s.label}
            className="w-full min-w-0 group bg-surface-card border border-border-default rounded-xl p-3.5 shadow-(--shadow-card) flex flex-col justify-between gap-2 transition-all duration-150 ease-out hover:border-primary"
          >
            {/* Top Row: Label + Top-Right Tinted Tactile Icon Badge */}
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-medium text-slate-500 truncate">
                {s.label}
              </p>
              <div
                className={`t-icon-badge h-9 w-9 rounded-xl flex items-center justify-center shrink-0 transition-all duration-150 ease-out group-hover:scale-105 group-hover:shadow-sm ${s.iconClass}`}
                aria-hidden="true"
              >
                <Icon size={17} strokeWidth={2} />
              </div>
            </div>

            {/* Middle Row: Bold Metric + Optional Right-Aligned Pill */}
            <div className="flex items-center justify-between gap-2 min-w-0">
              <p className="text-2xl font-bold tracking-tight text-slate-900 leading-none tabular-nums">
                {s.value}
              </p>
              {s.badge && (
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold shrink-0 tabular-nums whitespace-nowrap border border-current/15 ${s.badgeClass}`}
                >
                  {s.badge}
                </span>
              )}
            </div>

            {/* Bottom Row: Descriptor */}
            <p className="text-[11px] text-slate-500 truncate">{s.subtext}</p>
          </div>
        );
      })}
    </div>
  );
};

export default TimelineSummaryCards;
