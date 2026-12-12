import React, { useState, useMemo, useCallback } from "react";
import {
  Bell,
  Calendar,
  CheckCircle2,
  Clock,
  History,
  MessageSquare,
  Plus,
  Sparkles,
} from "lucide-react";
import { Avatar } from "../../../shared/components/ui/Avatar.jsx";
import { Badge } from "../../../shared/components/ui/Badge.jsx";
import { Button } from "../../../shared/components/ui/Button.jsx";
import {
  formatDate,
  formatDateForInput,
} from "../../../shared/utils/formatDate.js";
import { getWritableUserProjects } from "../utils/dashboardMetrics.js";
import { getEntityId, isTaskCompleted } from "../../tasks/utils/taskHelpers.js";

const PRIORITIES = [
  {
    value: "LOW",
    label: "Low",
    activeClass: "bg-slate-100 text-slate-800 border-slate-300",
  },
  {
    value: "MEDIUM",
    label: "Medium",
    activeClass: "bg-primary-light text-primary-hover border-primary-subtle",
  },
  {
    value: "HIGH",
    label: "High",
    activeClass: "bg-amber-50 text-amber-700 border-amber-200",
  },
  {
    value: "URGENT",
    label: "Urgent",
    activeClass: "bg-rose-50 text-accent-rose border-rose-200",
  },
];

function isSafeInternalRoute(link) {
  return (
    typeof link === "string" && link.startsWith("/") && !link.startsWith("//")
  );
}

function extractTaskIdFromLink(link) {
  if (typeof link !== "string") return null;
  const match = link.match(/^\/tasks\/([a-fA-F0-9]{24})/);
  return match ? match[1] : null;
}

function renderActivityIcon(item) {
  const typeLower = (item.type || "").toLowerCase();
  const textLower = `${item.title || ""} ${item.message || ""}`.toLowerCase();

  if (
    typeLower.includes("message") ||
    typeLower.includes("comment") ||
    textLower.includes("comment") ||
    textLower.includes("message")
  ) {
    return (
      <div className="w-8 h-8 rounded-lg bg-primary-light text-primary flex items-center justify-center shrink-0 mt-0.5">
        <MessageSquare size={14} />
      </div>
    );
  }

  if (
    typeLower.includes("assign") ||
    typeLower.includes("task") ||
    typeLower.includes("completed")
  ) {
    return (
      <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 mt-0.5">
        <CheckCircle2 size={14} />
      </div>
    );
  }

  if (item.source === "notification") {
    return (
      <div className="w-8 h-8 rounded-lg bg-primary-light text-primary flex items-center justify-center shrink-0 mt-0.5">
        <Bell size={14} />
      </div>
    );
  }

  return (
    <div className="w-8 h-8 rounded-lg bg-surface-subtle text-slate-600 flex items-center justify-center shrink-0 mt-0.5">
      <History size={14} />
    </div>
  );
}

/**
 * Modular Right Rail:
 * 1. My Schedule (unified t-surface-primary featured task card + Upcoming Deadlines list)
 * 2. Quick Personal Task (inline task creation form)
 * 3. My Recent Activities (notifications & task logs)
 */
export const ScheduleRightRail = ({
  user = null,
  tasks = [],
  projects = [],
  dueTodayFallback = null,
  upcomingFallback = null,
  notifications = [],
  unreadCount = 0,
  recentActivitiesFallback = null,
  loading = false,
  onOpenTask,
  onOpenTimeline,
  onCreateQuickTask,
  onMarkNotificationRead,
  onNavigate,
}) => {
  const [taskTitle, setTaskTitle] = useState("");
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [priority, setPriority] = useState("MEDIUM");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const todayStr = useMemo(() => formatDateForInput(new Date()), []);
  const currentUserId = useMemo(() => getEntityId(user), [user]);

  const { primaryTask, secondaryUpcoming, dueTodayCount } = useMemo(() => {
    const dueToday =
      tasks.length > 0
        ? tasks.filter(
            (t) =>
              !isTaskCompleted(t) &&
              t.dueDate &&
              formatDateForInput(t.dueDate) === todayStr,
          )
        : Array.isArray(dueTodayFallback)
          ? dueTodayFallback
          : [];

    const upcoming =
      tasks.length > 0
        ? tasks
            .filter(
              (t) =>
                !isTaskCompleted(t) &&
                t.dueDate &&
                !Number.isNaN(new Date(t.dueDate).getTime()) &&
                formatDateForInput(t.dueDate) >= todayStr,
            )
            .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))
        : Array.isArray(upcomingFallback)
          ? upcomingFallback
          : [];

    const priorityTask = dueToday[0] || upcoming[0] || null;
    const priorityTaskId = priorityTask?.id || priorityTask?._id;
    const secondary = upcoming
      .filter((t) => (t.id || t._id) !== priorityTaskId)
      .slice(0, 3);

    return {
      primaryTask: priorityTask,
      secondaryUpcoming: secondary,
      dueTodayCount: dueToday.length,
    };
  }, [tasks, dueTodayFallback, upcomingFallback, todayStr]);

  const writableProjects = useMemo(
    () => getWritableUserProjects(projects, user),
    [projects, user],
  );

  const activityItems = useMemo(() => {
    if (Array.isArray(notifications) && notifications.length > 0) {
      return notifications.slice(0, 4).map((n) => ({
        id: n._id || n.id,
        notifId: n._id || n.id,
        type: n.type || "notification",
        title:
          n.title ||
          (n.sender?.name ? `From ${n.sender.name}` : "Notification"),
        message: n.message,
        link: n.link,
        isUnread: !n.read && !n.isRead,
        source: "notification",
      }));
    }
    if (Array.isArray(recentActivitiesFallback)) {
      return recentActivitiesFallback.slice(0, 4).map((a) => ({
        id: a.id,
        notifId: a.id?.startsWith("notif-") ? a.id.replace("notif-", "") : null,
        type: a.type || "general",
        title: a.title,
        message: a.message,
        link: a.link,
        isUnread: false,
        source: a.source || "task_log",
      }));
    }
    return [];
  }, [notifications, recentActivitiesFallback]);

  const handleQuickSubmit = useCallback(
    async (e) => {
      e.preventDefault();
      const trimmed = taskTitle.trim();
      if (trimmed.length < 3 || isSubmitting || !onCreateQuickTask) return;

      setIsSubmitting(true);
      try {
        await onCreateQuickTask({
          title: trimmed,
          priority,
          status: "TODO",
          projectId: selectedProjectId || null,
          isIndividual: !selectedProjectId,
          assignees: currentUserId ? [currentUserId] : [],
        });
        setTaskTitle("");
        setPriority("MEDIUM");
      } catch {
        // Toast handled by useTasks
      } finally {
        setIsSubmitting(false);
      }
    },
    [
      taskTitle,
      isSubmitting,
      onCreateQuickTask,
      priority,
      selectedProjectId,
      currentUserId,
    ],
  );

  const handleOpenActivity = useCallback(
    (item) => {
      if (item.notifId && item.isUnread) {
        onMarkNotificationRead?.(item.notifId);
      }
      const taskId = extractTaskIdFromLink(item.link);
      if (taskId) {
        onOpenTask?.(taskId);
        return;
      }
      if (isSafeInternalRoute(item.link)) {
        onNavigate?.(item.link);
      }
    },
    [onMarkNotificationRead, onOpenTask, onNavigate],
  );

  const handleOpenTimeline = useCallback(() => {
    onOpenTimeline?.();
  }, [onOpenTimeline]);

  const primaryTaskId = primaryTask?.id || primaryTask?._id;

  const handleOpenPrimaryTask = useCallback(() => {
    if (primaryTaskId) {
      onOpenTask?.(primaryTask);
    }
  }, [primaryTaskId, primaryTask, onOpenTask]);

  const primaryProjectName =
    primaryTask?.projectName ||
    (typeof primaryTask?.project === "object"
      ? primaryTask?.project?.name
      : null) ||
    "Individual Task";

  return (
    <div className="space-y-6">
      {/* 1. My Schedule */}
      <div className="bg-surface-card rounded-xl border border-border-default shadow-(--shadow-card) p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-base font-bold text-slate-900 tracking-tight truncate">
              My Schedule
            </h2>
            {dueTodayCount > 0 && (
              <Badge
                variant="warning"
                className="text-[10px] px-2 shrink-0 tabular-nums"
              >
                {dueTodayCount} due today
              </Badge>
            )}
          </div>
          <button
            type="button"
            onClick={handleOpenTimeline}
            title="Open Schedule Calendar"
            aria-label="Open Schedule Calendar"
            className="t-surface-neutral w-8 h-8 rounded-lg flex items-center justify-center text-slate-600 hover:text-primary transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
          >
            <Calendar size={14} />
          </button>
        </div>

        {loading && !primaryTask ? (
          <div
            className="space-y-3 animate-pulse"
            aria-label="Loading schedule"
          >
            <div className="rounded-xl p-4 sm:p-5 bg-surface-subtle/80 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="h-3.5 w-28 rounded bg-surface-subtle" />
                <div className="h-3 w-16 rounded bg-surface-subtle" />
              </div>
              <div className="space-y-2">
                <div className="h-4 w-4/5 rounded bg-surface-subtle" />
                <div className="h-4 w-2/3 rounded bg-surface-subtle" />
              </div>
              <div className="flex items-center justify-between pt-0.5">
                <div className="flex items-center -space-x-2">
                  <div className="w-7 h-7 rounded-full bg-surface-subtle" />
                  <div className="w-7 h-7 rounded-full bg-surface-subtle" />
                </div>
                <div className="h-5 w-16 rounded-full bg-surface-subtle" />
              </div>
            </div>

            <div className="space-y-1.5 pt-1">
              <div className="h-3 w-28 rounded bg-surface-subtle" />
              {Array.from({ length: 3 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-10 rounded-xl bg-surface-input/70 border border-border-default/70"
                />
              ))}
            </div>
          </div>
        ) : primaryTask ? (
          <div className="space-y-3">
            {/* Unified Tactile Featured Scheduled Task Card */}
            <button
              type="button"
              onClick={handleOpenPrimaryTask}
              className="t-surface-primary w-full text-left rounded-lg p-4 sm:p-5 text-white space-y-3.5 transition-all duration-150 ease-out active:scale-[0.99] cursor-pointer focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-white/90 truncate max-w-44">
                  {primaryProjectName}
                </span>
                <span className="font-medium text-white/85 text-[11px] shrink-0">
                  {formatDateForInput(primaryTask.dueDate) === todayStr
                    ? "Due Today"
                    : `Due ${formatDate(primaryTask.dueDate)}`}
                </span>
              </div>

              <h3 className="text-base font-bold text-white leading-snug line-clamp-2">
                {primaryTask.title}
              </h3>

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <div className="flex items-center -space-x-2">
                  {Array.isArray(primaryTask.assignees) &&
                  primaryTask.assignees.length > 0 ? (
                    primaryTask.assignees
                      .slice(0, 3)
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
                          size="sm"
                          className="w-7 h-7 ring-2 ring-white/30"
                        />
                      ))
                  ) : (
                    <div className="w-7 h-7 rounded-full bg-white text-primary font-bold text-[11px] flex items-center justify-center ring-2 ring-white/30">
                      {(user?.name || "ME").slice(0, 2).toUpperCase()}
                    </div>
                  )}
                </div>

                <span className="text-[10px] font-bold tracking-wider uppercase bg-white/20 text-white px-2.5 py-0.5 rounded-full">
                  {primaryTask.priority || "MEDIUM"}
                </span>
              </div>
            </button>

            {/* Upcoming Deadlines List */}
            <div className="space-y-1.5 pt-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Upcoming Deadlines
              </p>
              {secondaryUpcoming.length > 0 ? (
                secondaryUpcoming.map((item) => {
                  const itemId = item.id || item._id;
                  return (
                    <button
                      key={itemId}
                      type="button"
                      onClick={() => itemId && onOpenTask?.(item)}
                      className="w-full text-left px-3 py-2.5 rounded-lg bg-surface-input/70 border border-border-default hover:border-primary/40 hover:bg-surface-card flex items-center justify-between gap-2 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
                    >
                      <span className="text-xs font-semibold text-slate-800 truncate">
                        {item.title}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 shrink-0">
                        <Clock size={11} />
                        {formatDate(item.dueDate)}
                      </span>
                    </button>
                  );
                })
              ) : (
                <div className="px-3 py-2.5 rounded-xl border border-dashed border-border-default bg-surface-input/50 text-[11px] text-slate-400 text-center">
                  No additional upcoming deadlines.
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="p-5 rounded-xl bg-surface-input border border-dashed border-border-default text-center space-y-1">
            <p className="text-xs font-semibold text-slate-700">
              No upcoming deadlines
            </p>
            <p className="text-[11px] text-slate-400">
              Tasks with upcoming due dates will appear here automatically.
            </p>
          </div>
        )}
      </div>

      {/* 2. Quick Personal Task */}
      {loading && !primaryTask && projects.length === 0 ? (
        <div
          className="bg-surface-card rounded-xl border border-border-default shadow-(--shadow-card) p-5 space-y-3.5 animate-pulse"
          aria-label="Loading quick task form"
        >
          <div className="flex items-center justify-between">
            <div className="h-5 w-36 rounded bg-surface-subtle" />
            <div className="w-6 h-6 rounded-full bg-surface-subtle" />
          </div>
          <div className="space-y-1">
            <div className="h-3 w-16 rounded bg-surface-subtle" />
            <div className="h-8.5 w-full rounded-lg bg-surface-subtle" />
          </div>
          <div className="space-y-1">
            <div className="h-3 w-24 rounded bg-surface-subtle" />
            <div className="h-8.5 w-full rounded-lg bg-surface-subtle" />
          </div>
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <div className="flex items-center gap-1">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-6 w-12 rounded-md bg-surface-subtle"
                />
              ))}
            </div>
            <div className="w-9 h-9 rounded-lg bg-surface-subtle shrink-0" />
          </div>
        </div>
      ) : (
        <form
          onSubmit={handleQuickSubmit}
          className="bg-surface-card rounded-xl border border-border-default shadow-(--shadow-card) p-5 space-y-3.5"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles size={15} className="text-primary" />
              <h2 className="text-base font-bold text-slate-900 tracking-tight">
                Quick Personal Task
              </h2>
            </div>
            <Avatar
              src={user?.avatar}
              name={user?.name}
              email={user?.email}
              size="xs"
            />
          </div>

          <div>
            <label
              htmlFor="quick-task-title"
              className="block text-[11px] font-semibold text-slate-500 mb-1"
            >
              Task Title
            </label>
            <input
              id="quick-task-title"
              type="text"
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="Add a task for yourself..."
              className="w-full px-3.5 py-2 bg-surface-input text-xs font-medium text-slate-800 rounded-lg border border-border-default shadow-[inset_0_1.5px_2px_rgba(15,23,42,0.05)] focus:border-primary focus:bg-white focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30 transition-all placeholder:text-slate-400"
            />
          </div>

          <div>
            <label
              htmlFor="quick-task-scope"
              className="block text-[11px] font-semibold text-slate-500 mb-1"
            >
              Workspace Scope
            </label>
            <select
              id="quick-task-scope"
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className="w-full px-3 py-2 bg-surface-input text-xs font-medium text-slate-700 rounded-lg border border-border-default shadow-[inset_0_1.5px_2px_rgba(15,23,42,0.05)] focus:border-primary focus:bg-white focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30 transition-all"
            >
              <option value="">Personal (Individual Task)</option>
              {writableProjects.map((p) => {
                const pId = p.id || p._id;
                return (
                  <option key={pId} value={pId}>
                    {p.name}
                  </option>
                );
              })}
            </select>
          </div>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <div className="flex items-center gap-1 flex-wrap">
              {PRIORITIES.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setPriority(item.value)}
                  className={`px-2 py-1 rounded-lg text-[10px] font-semibold border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30 ${
                    priority === item.value
                      ? item.activeClass
                      : "bg-surface-subtle text-slate-500 border-transparent hover:bg-slate-200/70"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={isSubmitting}
              disabled={taskTitle.trim().length < 3 || isSubmitting}
              title="Create personal task"
              aria-label="Create personal task"
              className="w-9 h-9 p-0! rounded-lg shrink-0"
            >
              {!isSubmitting && <Plus size={16} />}
            </Button>
          </div>
        </form>
      )}

      {/* 3. My Recent Activities */}
      <div className="bg-surface-card rounded-xl border border-border-default shadow-(--shadow-card) p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-primary-light text-primary flex items-center justify-center shrink-0">
              <Bell size={14} />
            </div>
            <h2 className="text-base font-bold text-slate-900 tracking-tight truncate">
              My Recent Activities
            </h2>
          </div>
          <Badge
            variant="primary"
            className="text-[11px] px-2 shrink-0 tabular-nums"
          >
            {unreadCount > 0
              ? `${unreadCount} unread`
              : `${activityItems.length} recent`}
          </Badge>
        </div>

        <div className="space-y-2">
          {loading && activityItems.length === 0 ? (
            <div
              className="space-y-2 animate-pulse"
              aria-label="Loading recent activities"
            >
              {Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-3 p-3 rounded-xl border border-border-default/70 bg-surface-input/70"
                >
                  <div className="w-8 h-8 rounded-lg bg-surface-subtle shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="h-3.5 w-32 rounded bg-surface-subtle" />
                    <div className="h-3 w-full rounded bg-surface-subtle" />
                  </div>
                </div>
              ))}
            </div>
          ) : activityItems.length > 0 ? (
            activityItems.map((item) => {
              const clickable = isSafeInternalRoute(item.link) || item.isUnread;
              return (
                <div
                  key={item.id}
                  role={clickable ? "button" : undefined}
                  tabIndex={clickable ? 0 : undefined}
                  onClick={() => clickable && handleOpenActivity(item)}
                  onKeyDown={(e) => {
                    if (clickable && (e.key === "Enter" || e.key === " ")) {
                      e.preventDefault();
                      handleOpenActivity(item);
                    }
                  }}
                  className={`flex items-start gap-3 p-3 rounded-xl border transition-all group focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30 ${
                    clickable ? "cursor-pointer" : ""
                  } ${
                    item.isUnread
                      ? "bg-primary-light/60 border-primary-subtle hover:bg-primary-light"
                      : "bg-surface-input/70 border-border-default hover:bg-surface-card"
                  }`}
                >
                  {renderActivityIcon(item)}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-semibold text-slate-900 leading-tight group-hover:text-primary-hover transition-colors truncate">
                        {item.title}
                      </h3>
                      {item.isUnread && (
                        <span
                          className="w-2 h-2 rounded-full bg-primary shrink-0"
                          aria-label="Unread notification"
                        />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-600 line-clamp-2 mt-0.5 leading-relaxed">
                      {item.message}
                    </p>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="p-4 text-center text-xs text-slate-500 bg-surface-input rounded-xl border border-dashed border-border-default">
              No personal alerts or activities yet. Updates on your tasks and
              projects appear here.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ScheduleRightRail;
