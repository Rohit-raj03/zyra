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
        iconBoxClass: "bg-[#eff6ff] border-[#dbeafe] text-[#3f96fd]",
      },
      {
        label: "Deliverables Completed",
        value: `${completedTasksCount} / ${totalTasksCount}`,
        subtext: "Overall deliverable progress",
        badge: `${completionRate}% done`,
        badgeClass: "bg-[#dcfce7] text-[#059669]",
        icon: CheckCircle2,
        iconBoxClass: "bg-[#ecfdf5] border-[#d1fae5] text-[#10b981]",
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
        iconBoxClass: "bg-[#f5f3ff] border-[#ede9fe] text-[#8b5cf6]",
      },
      {
        label: "Tasks In Progress",
        value: String(inProgressCount).padStart(2, "0"),
        subtext: "Currently in active development",
        badge: null,
        icon: Clock,
        iconBoxClass: "bg-[#ecfeff] border-[#cffafe] text-[#06b6d4]",
      },
    ];
  }, [tasks, projects]);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 lg:gap-5">
      {stats.map((s) => {
        const Icon = s.icon;
        return (
          <div
            key={s.label}
            className="group bg-white rounded-2xl border border-slate-200/90 p-5 shadow-[0_2px_10px_-2px_rgba(15,23,42,0.04)] flex flex-col justify-between gap-3.5 transition-all duration-150 hover:border-slate-300/90"
          >
            {/* Top Row: Uppercase Label + Top-Right Tinted Tactile Icon Box */}
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase truncate">
                {s.label}
              </p>
              <div
                className={`w-10 h-10 rounded-[10px] border shadow-xs flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105 ${s.iconBoxClass}`}
                aria-hidden="true"
              >
                <Icon size={18} strokeWidth={2} />
              </div>
            </div>

            {/* Middle Row: Bold Metric */}
            <p className="text-[26px] font-bold tracking-tight text-slate-900 leading-tight tabular-nums">
              {s.value}
            </p>

            {/* Bottom Row: Descriptor + Optional Status Pill */}
            <div className="flex items-center justify-between gap-2 min-w-0">
              <p className="text-xs text-slate-500 truncate">{s.subtext}</p>
              {s.badge && (
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-medium shrink-0 tabular-nums whitespace-nowrap ${s.badgeClass}`}
                >
                  {s.badge}
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default TimelineSummaryCards;
