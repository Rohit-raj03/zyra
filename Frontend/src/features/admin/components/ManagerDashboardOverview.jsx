import React from "react";
import {
  Users,
  UserCheck,
  UserX,
  FolderKanban,
  ListTodo,
  CheckCircle2,
  Clock,
  AlertCircle,
  Calendar,
  Activity,
  History,
  Briefcase,
  ChevronRight,
  Mail,
  BarChart3,
} from "lucide-react";
import { Avatar } from "../../../shared/components/ui/Avatar.jsx";
import { Badge } from "../../../shared/components/ui/Badge.jsx";
import { AdminProjectProgress } from "./AdminProjectProgress.jsx";
import { formatDate } from "../../../shared/utils/formatDate.js";

/**
 * Feature Component: ManagerDashboardOverview
 * Layer: features/admin/components/
 * Responsibility: Manager-scoped executive dashboard inside the existing Admin Panel.
 */
export const ManagerDashboardOverview = ({
  dashboard,
  metrics,
  projects = [],
  onSelectTab,
  onProjectClick,
}) => {
  const summary = dashboard?.summary || {};

  const kpiCards = [
    {
      label: "Total Employees",
      value: summary.totalEmployees ?? metrics?.totalUsers ?? 0,
      icon: Users,
      iconBg: "bg-indigo-50 text-indigo-600",
    },
    {
      label: "Active Employees",
      value: summary.activeEmployees ?? metrics?.activeUsers ?? 0,
      icon: UserCheck,
      iconBg: "bg-emerald-50 text-emerald-600",
    },
    {
      label: "Inactive Employees",
      value: summary.inactiveEmployees ?? 0,
      icon: UserX,
      iconBg: "bg-slate-100 text-slate-600",
    },
    {
      label: "Total Projects",
      value: summary.totalProjects ?? metrics?.totalProjects ?? 0,
      icon: FolderKanban,
      iconBg: "bg-blue-50 text-blue-600",
    },
    {
      label: "Total Tasks",
      value: summary.totalTasks ?? metrics?.totalTasks ?? 0,
      icon: ListTodo,
      iconBg: "bg-purple-50 text-purple-600",
    },
    {
      label: "Completed Tasks",
      value: summary.completedTasks ?? metrics?.completedTasks ?? 0,
      icon: CheckCircle2,
      iconBg: "bg-emerald-50 text-emerald-600",
    },
    {
      label: "Pending Tasks",
      value:
        summary.pendingTasks ??
        Math.max(
          0,
          (metrics?.totalTasks ?? 0) - (metrics?.completedTasks ?? 0)
        ),
      icon: Clock,
      iconBg: "bg-amber-50 text-amber-600",
    },
    {
      label: "Overdue Tasks",
      value: summary.overdueTasks ?? metrics?.overdueTasks ?? 0,
      icon: AlertCircle,
      iconBg: "bg-rose-50 text-rose-600",
      isDanger: (summary.overdueTasks ?? metrics?.overdueTasks ?? 0) > 0,
      onClick: () => onSelectTab?.("overdue-tasks"),
    },
    {
      label: "Invitations",
      value: dashboard?.invitationStats?.total ?? 0,
      icon: Mail,
      iconBg: "bg-purple-50 text-purple-600",
      onClick: () => onSelectTab?.("invitations"),
    },
  ];

  const projectProgressList =
    dashboard?.projectProgress && dashboard.projectProgress.length > 0
      ? dashboard.projectProgress
      : projects;

  const recentEmployeeActivities = dashboard?.recentEmployeeActivities || [];
  const recentTaskActivities = dashboard?.recentTaskActivities || [];
  const employeeWorkload = dashboard?.employeeWorkload || [];
  const upcomingDeadlines = dashboard?.upcomingDeadlines || [];

  return (
    <div className="space-y-8 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 tracking-tight">
            Manager Overview
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Organization-wide projects, employee workload, deadlines, and task throughput
          </p>
        </div>
        <button
          type="button"
          onClick={() => onSelectTab?.("analytics")}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white border border-slate-200 hover:border-indigo-200 hover:text-primary text-xs font-bold text-slate-700 shadow-xs transition-all cursor-pointer self-start sm:self-auto"
        >
          <BarChart3 size={15} className="text-primary" />
          <span>View Analytics</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              onClick={card.onClick}
              className={`p-5 bg-white rounded-3xl border shadow-sm transition-all ${
                card.onClick ? "cursor-pointer hover:border-indigo-200" : ""
              } ${
                card.isDanger ? "border-rose-100 bg-rose-50/20" : "border-slate-100/90"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  {card.label}
                </span>
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center ${card.iconBg}`}
                >
                  <Icon size={15} />
                </div>
              </div>
              <p
                className={`text-2xl font-extrabold mt-2 tracking-tight ${
                  card.isDanger ? "text-rose-600" : "text-slate-900"
                }`}
              >
                {card.value}
              </p>
            </div>
          );
        })}
      </div>

      {/* Project Progress + Employee Workload */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6">
          <AdminProjectProgress
            projects={projectProgressList}
            onProjectClick={onProjectClick}
          />
        </div>

        <div className="lg:col-span-6 p-6 bg-white rounded-3xl border border-slate-100/90 shadow-sm space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Briefcase size={15} className="text-primary" />
                <span>Employee Workload</span>
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Active, completed, and overdue allocation across organization tasks
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectTab?.("users")}
              className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
            >
              <span>Team</span>
              <ChevronRight size={13} />
            </button>
          </div>

          {employeeWorkload.length > 0 ? (
            <div className="space-y-3">
              {employeeWorkload.map((emp) => {
                const pct =
                  emp.totalTasks > 0
                    ? Math.round((emp.completedTasks / emp.totalTasks) * 100)
                    : 0;
                return (
                  <div
                    key={emp.userId}
                    className="p-3.5 rounded-2xl bg-slate-50/70 border border-slate-100 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar src={emp.avatar} name={emp.name} size="sm" />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-800 truncate">
                            {emp.name}
                          </p>
                          <p className="text-[10px] text-slate-400 truncate">
                            {emp.jobTitle || emp.department || emp.email}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 text-[10px] font-bold">
                        <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700">
                          {emp.pendingTasks} pending
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                          {emp.completedTasks} done
                        </span>
                        {emp.overdueTasks > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-600">
                            {emp.overdueTasks} overdue
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="w-full bg-slate-200/70 rounded-full h-1.5 overflow-hidden">
                      <div
                        className="h-1.5 rounded-full bg-primary transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-slate-400 py-8 text-center">
              No assigned task workload recorded in your permitted projects yet.
            </p>
          )}
        </div>
      </div>

      {/* Upcoming Deadlines + Recent Task Activities + Recent Employee Activities */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Upcoming Deadlines */}
        <div className="lg:col-span-4 p-6 bg-white rounded-3xl border border-slate-100/90 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Calendar size={15} className="text-primary" />
              <span>Upcoming Deadlines</span>
            </h3>
            <button
              type="button"
              onClick={() => onSelectTab?.("tasks")}
              className="text-xs font-semibold text-primary hover:underline"
            >
              All Tasks
            </button>
          </div>

          {upcomingDeadlines.length > 0 ? (
            <div className="space-y-2.5">
              {upcomingDeadlines.map((t) => (
                <div
                  key={t.id || t._id}
                  className="p-3 rounded-2xl bg-slate-50/70 border border-slate-100 space-y-1"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-bold text-slate-800 line-clamp-1">
                      {t.title}
                    </p>
                    <Badge
                      variant={
                        t.priority === "URGENT" || t.priority === "HIGH"
                          ? "danger"
                          : "default"
                      }
                    >
                      {t.priority}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-slate-500">
                    <span className="truncate">{t.projectName}</span>
                    <span className="font-semibold text-indigo-600 shrink-0">
                      Due {formatDate(t.dueDate)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400 py-8 text-center">
              No upcoming task deadlines found.
            </p>
          )}
        </div>

        {/* Recent Task Activities */}
        <div className="lg:col-span-4 p-6 bg-white rounded-3xl border border-slate-100/90 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <History size={15} className="text-primary" />
              <span>Recent Task Activities</span>
            </h3>
            <button
              type="button"
              onClick={() => onSelectTab?.("task-logs")}
              className="text-xs font-semibold text-primary hover:underline"
            >
              Task Logs
            </button>
          </div>

          {recentTaskActivities.length > 0 ? (
            <div className="space-y-2.5">
              {recentTaskActivities.slice(0, 6).map((log) => (
                <div
                  key={log.id}
                  className="p-3 rounded-2xl bg-slate-50/70 border border-slate-100 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800 truncate">
                      {log.taskTitle}
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 shrink-0">
                      {log.newStatus || log.action}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 line-clamp-1">
                    {log.details || log.action}
                  </p>
                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                    <span>{log.updatedBy?.name || "Team Member"}</span>
                    <span>{formatDate(log.timestamp)}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400 py-8 text-center">
              No recent task activity recorded yet.
            </p>
          )}
        </div>

        {/* Recent Employee Activities */}
        <div className="lg:col-span-4 p-6 bg-white rounded-3xl border border-slate-100/90 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Activity size={15} className="text-primary" />
              <span>Recent Employee Activities</span>
            </h3>
            <button
              type="button"
              onClick={() => onSelectTab?.("users")}
              className="text-xs font-semibold text-primary hover:underline"
            >
              Directory
            </button>
          </div>

          {recentEmployeeActivities.length > 0 ? (
            <div className="space-y-2.5">
              {recentEmployeeActivities.slice(0, 6).map((item) => (
                <div
                  key={item.id}
                  className="flex items-start gap-2.5 p-3 rounded-2xl bg-slate-50/70 border border-slate-100"
                >
                  <Avatar
                    src={item.actorAvatar}
                    name={item.actorName}
                    size="xs"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-slate-700 leading-snug">
                      <span className="font-bold text-slate-900">
                        {item.actorName}
                      </span>{" "}
                      {item.action}{" "}
                      <span className="font-semibold text-primary">
                        {item.target}
                      </span>
                    </p>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      {formatDate(item.timestamp)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400 py-8 text-center">
              No recent employee activities found.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

export default ManagerDashboardOverview;
