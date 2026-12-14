import React, { useState, useRef, useEffect, useMemo, useCallback } from "react";
import {
  Activity,
  Bell,
  Check,
  ChevronRight,
  FileText,
  Plus,
  RefreshCw,
  AtSign,
  UserPlus,
  MessageSquare,
  CheckCircle2,
  FolderPlus,
  Trash2,
  ArrowRight,
  X,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import { useNotifications } from "../hooks/useNotifications.js";
import { Avatar } from "../../../shared/components/ui/Avatar.jsx";
import { ThinScrollbar } from "../../../shared/components/ui/ThinScrollbar.jsx";
import { openTaskOverview } from "../../tasks/store/taskSlice.js";

const FILTER_TABS = [
  { id: "all", label: "All" },
  { id: "unread", label: "Unread" },
  { id: "tasks", label: "Tasks" },
  { id: "projects", label: "Projects" },
  { id: "dm", label: "DM" },
];

const TYPE_META = {
  assignment: {
    actionLabel: "Assigned",
    tagLabel: "Task",
    badgeClass: "bg-primary/10 text-primary border border-primary/20",
    miniIcon: UserPlus,
    miniBgClass: "bg-primary text-white",
    systemIcon: FileText,
  },
  mention: {
    actionLabel: "Mentioned",
    tagLabel: "Mention",
    badgeClass: "bg-amber-50 text-amber-700 border border-amber-200/70",
    miniIcon: AtSign,
    miniBgClass: "bg-slate-700 text-white",
    systemIcon: FileText,
  },
  comment: {
    actionLabel: "Commented",
    tagLabel: "Comment",
    badgeClass: "bg-sky-50 text-sky-700 border border-sky-200/70",
    miniIcon: MessageSquare,
    miniBgClass: "bg-slate-700 text-white",
    systemIcon: FileText,
  },
  status_change: {
    actionLabel: "Updated",
    tagLabel: "Status",
    badgeClass: "bg-amber-50 text-amber-700 border border-amber-200/70",
    miniIcon: RefreshCw,
    miniBgClass: "bg-amber-500 text-white",
    systemIcon: CheckCircle2,
  },
  project_invite: {
    actionLabel: "New Project",
    tagLabel: "Project",
    badgeClass: "bg-primary/10 text-primary border border-primary/20",
    miniIcon: Plus,
    miniBgClass: "bg-emerald-500 text-white",
    systemIcon: FileText,
  },
  task_created: {
    actionLabel: "Created",
    tagLabel: "Task",
    badgeClass: "bg-primary/10 text-primary border border-primary/20",
    miniIcon: Plus,
    miniBgClass: "bg-emerald-500 text-white",
    systemIcon: CheckCircle2,
  },
  task_assigned: {
    actionLabel: "Assigned",
    tagLabel: "Task",
    badgeClass: "bg-slate-100 text-slate-700 border border-slate-200/80",
    miniIcon: UserPlus,
    miniBgClass: "bg-primary text-white",
    systemIcon: FileText,
  },
  task_deleted: {
    actionLabel: "Deleted",
    tagLabel: "Deleted",
    badgeClass: "bg-rose-50 text-rose-700 border border-rose-200/70",
    miniIcon: Trash2,
    miniBgClass: "bg-slate-700 text-white",
    systemIcon: FileText,
  },
  general: {
    actionLabel: "Updated",
    tagLabel: "Task",
    badgeClass: "bg-slate-100 text-slate-700 border border-slate-200/80",
    miniIcon: Activity,
    miniBgClass: "bg-slate-700 text-white",
    systemIcon: FileText,
  },
};

function normalizeInlineText(text) {
  if (typeof text !== "string") return "";
  return text.replace(/\s+/g, " ").trim();
}

function extractActorNameFromMessage(message) {
  const clean = normalizeInlineText(message);
  if (!clean) return "";

  const verbMatch = clean.match(
    /^([A-Za-z0-9._-]+(?:\s+[A-Za-z0-9._-]+){0,3})\s+(?:assigned you|mentioned you|commented|changed|added you|updated|created|deleted|sent)\b/i,
  );
  if (verbMatch?.[1]) {
    const candidate = verbMatch[1].trim();
    if (!/^(you|task|project|deleted|on)$/i.test(candidate)) {
      return candidate;
    }
  }

  const colonMatch = clean.match(/^([^:]{2,40}):\s+/);
  if (colonMatch?.[1] && !/^on\s+"/i.test(colonMatch[1])) {
    return colonMatch[1].trim();
  }

  return "";
}

function isDirectMessageNotification(item) {
  return Boolean(
    item && (item.link === "/messages" || /direct message/i.test(item.title || "")),
  );
}

function isTaskNotification(item) {
  if (!item || isDirectMessageNotification(item)) return false;
  const t = (item.type || "").toLowerCase();
  if (t === "project_invite") return false;
  return (
    Boolean(item.relatedTask) ||
    /^\/tasks\//.test(item.link || "") ||
    t === "assignment" ||
    t === "status_change" ||
    t === "mention" ||
    t === "comment" ||
    t.startsWith("task_")
  );
}

function isProjectNotification(item) {
  if (!item) return false;
  const t = (item.type || "").toLowerCase();
  return (
    t === "project_invite" ||
    (Boolean(item.relatedProject) && /^\/projects\//.test(item.link || ""))
  );
}

function parseNotificationCardContent(item) {
  const typeKey = item.type || "general";
  const meta = TYPE_META[typeKey] || TYPE_META.general;
  const rawActor = item.sender || null;
  const cleanMsg = normalizeInlineText(item.message);
  const cleanTitle = normalizeInlineText(item.title);
  const actorFromObj =
    rawActor?.name || rawActor?.username || rawActor?.email?.split("@")[0] || "";
  const parsedActorName = actorFromObj || extractActorNameFromMessage(cleanMsg);
  const resolvedActor = rawActor
    ? { ...rawActor, name: parsedActorName || rawActor.name || "Teammate" }
    : parsedActorName
      ? { name: parsedActorName }
      : null;

  const actorLabel = parsedActorName || "Teammate";

  const isDirectMessage =
    item.link === "/messages" || /direct message/i.test(cleanTitle);

  if (isDirectMessage) {
    const colonIdx = cleanMsg.indexOf(":");
    const preview =
      colonIdx > 0 && colonIdx < 42
        ? cleanMsg.slice(colonIdx + 1).trim()
        : cleanMsg;
    return {
      headline: preview || cleanTitle || "New message",
      actorLabel,
      actionLabel: "Direct Message",
      badgeText: "Chat",
      badgeClass: "bg-sky-50 text-sky-700 border border-sky-200/70",
      resolvedActor,
      meta: {
        ...meta,
        miniIcon: MessageSquare,
        miniBgClass: "bg-primary text-white",
      },
    };
  }

  if (typeKey === "status_change") {
    const taskQuote = cleanMsg.match(/"([^"]+)"/)?.[1];
    const transitionMatch = cleanMsg.match(
      /\bfrom\s+([A-Z0-9_ ]+?)\s+to\s+([A-Z0-9_ ]+?)\.?$/i,
    );
    const statusBadge = transitionMatch
      ? `${transitionMatch[1].trim().toUpperCase()} → ${transitionMatch[2].trim().toUpperCase()}`
      : meta.tagLabel;

    return {
      headline: item.relatedTask?.title || taskQuote || cleanTitle || cleanMsg,
      actorLabel,
      actionLabel: meta.actionLabel,
      badgeText: statusBadge,
      badgeClass: meta.badgeClass,
      resolvedActor,
      meta,
    };
  }

  if (typeKey === "project_invite") {
    const projectMatch = cleanMsg.match(/project\s+"([^"]+)"/i)?.[1];
    const roleMatch = cleanMsg.match(/\bas\s+([^.]+)\.?$/i)?.[1]?.trim();
    const projectTitle =
      item.relatedProject?.name || projectMatch || cleanTitle;

    return {
      headline: projectTitle || "Project Invitation",
      actorLabel,
      actionLabel: meta.actionLabel,
      badgeText: roleMatch || meta.tagLabel,
      badgeClass: meta.badgeClass,
      resolvedActor,
      meta: {
        ...meta,
        miniIcon: FolderPlus,
      },
    };
  }

  const quotedTask = cleanMsg.match(/"([^"]+)"/)?.[1];
  const headline =
    item.relatedTask?.title ||
    quotedTask ||
    cleanTitle ||
    cleanMsg ||
    "Notification";

  const projectName =
    item.relatedProject?.name ||
    (/\bindividual\b/i.test(cleanMsg) ? "Personal" : "");

  const badgeText = projectName
    ? `${projectName} • ${meta.tagLabel}`
    : meta.tagLabel;

  return {
    headline,
    actorLabel,
    actionLabel: meta.actionLabel,
    badgeText,
    badgeClass: meta.badgeClass,
    resolvedActor,
    meta,
  };
}

const NotificationAvatarBadge = ({ actor, meta }) => {
  const MiniIcon = meta.miniIcon || Activity;
  const SystemIcon = meta.systemIcon || FileText;

  return (
    <div className="relative w-9 h-9 shrink-0">
      {actor ? (
        <Avatar
          src={actor.avatar}
          name={actor.name}
          email={actor.email}
          size="md"
          className="w-9 h-9"
        />
      ) : (
        <div className="w-9 h-9 rounded-full bg-primary/10 text-primary flex items-center justify-center">
          <SystemIcon className="w-4 h-4" aria-hidden="true" />
        </div>
      )}
      <span
        className={`absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full ring-2 ring-white flex items-center justify-center ${meta.miniBgClass}`}
        aria-hidden="true"
      >
        <MiniIcon className="w-2.5 h-2.5" />
      </span>
    </div>
  );
};

function formatRelativeTime(dateInput) {
  if (!dateInput) return "";
  const date = new Date(dateInput);
  if (Number.isNaN(date.getTime())) return "";

  const diffSeconds = Math.max(
    0,
    Math.floor((Date.now() - date.getTime()) / 1000),
  );
  if (diffSeconds < 60) return "now";
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays}d`;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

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

/**
 * Feature Component: NotificationDropdown
 * Layer: features/notifications/components/
 * Responsibility: Compact 2-line Navbar notification drawer with All / Unread / Tasks / Projects tabs,
 * strict rounded-xl / rounded-lg geometry, unread-only backend filtering, and instant optimistic removal.
 */
export const NotificationDropdown = ({ onOpen }) => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const {
    notifications = [],
    allNotifications = [],
    unreadCount = 0,
    loading,
    historyLoading,
    markAsRead,
    markAllAsRead,
    dismissNotification,
    refreshNotifications,
    refreshHistory,
  } = useNotifications();

  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("unread");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const containerRef = useRef(null);
  const abortControllerRef = useRef(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const ensureActiveSignal = useCallback(() => {
    if (
      !abortControllerRef.current ||
      abortControllerRef.current.signal.aborted
    ) {
      abortControllerRef.current = new AbortController();
    }
    return abortControllerRef.current.signal;
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (event) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    document.addEventListener("pointerdown", handleClickOutside, true);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handleClickOutside, true);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const handleToggle = useCallback(() => {
    const next = !isOpen;
    setIsOpen(next);
    if (next) {
      onOpen?.();
      const signal = ensureActiveSignal();
      refreshNotifications(false, { signal }).catch(() => {});
      refreshHistory(false, { signal }).catch(() => {});
    }
  }, [
    isOpen,
    onOpen,
    ensureActiveSignal,
    refreshNotifications,
    refreshHistory,
  ]);

  const handleTabChange = useCallback(
    (tabId) => {
      setActiveTab(tabId);
      const signal = ensureActiveSignal();
      if (tabId === "unread") {
        refreshNotifications(false, { signal }).catch(() => {});
      } else {
        refreshHistory(false, { signal }).catch(() => {});
      }
    },
    [ensureActiveSignal, refreshNotifications, refreshHistory],
  );

  const handleRefresh = useCallback(async () => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsRefreshing(true);
    try {
      await Promise.allSettled([
        refreshNotifications(true, { signal: controller.signal }),
        activeTab !== "unread"
          ? refreshHistory(true, { signal: controller.signal })
          : Promise.resolve(),
      ]);
    } finally {
      if (!controller.signal.aborted) {
        setIsRefreshing(false);
      }
    }
  }, [refreshNotifications, refreshHistory, activeTab]);

  const handleNotificationClick = useCallback(
    (item) => {
      const id = item.id || item._id;
      const isUnread = !item.read && !item.isRead;
      if (isUnread && id) {
        markAsRead(id);
      }
      setIsOpen(false);
      const taskId =
        extractTaskIdFromLink(item.link) ||
        item.relatedTask?._id ||
        item.relatedTask?.id;
      if (taskId) {
        dispatch(openTaskOverview(taskId));
        return;
      }
      if (isSafeInternalRoute(item.link)) {
        navigate(item.link);
      }
    },
    [markAsRead, dispatch, navigate],
  );

  const handleDismiss = useCallback(
    (event, id) => {
      event.stopPropagation();
      if (id) {
        dismissNotification(id);
      }
    },
    [dismissNotification],
  );

  const visibleItems = useMemo(() => {
    if (activeTab === "unread") {
      return notifications;
    }
    if (activeTab === "tasks") {
      return allNotifications.filter(isTaskNotification);
    }
    if (activeTab === "projects") {
      return allNotifications.filter(isProjectNotification);
    }
    if (activeTab === "dm") {
      return allNotifications.filter(isDirectMessageNotification);
    }
    return allNotifications;
  }, [activeTab, notifications, allNotifications]);

  const isTabLoading =
    activeTab === "unread"
      ? loading && visibleItems.length === 0
      : historyLoading && visibleItems.length === 0;

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={handleToggle}
        aria-label="Notifications"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        className="relative w-9 h-9 rounded-lg border border-transparent box-border bg-transparent flex items-center justify-center text-slate-600 hover:bg-white hover:border-border-default hover:shadow-xs hover:text-primary transition-all duration-150 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
      >
        <Bell className="w-4.5 h-4.5" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-4.5 h-4.5 px-1 rounded-full bg-primary text-white text-[10px] font-bold leading-none tabular-nums flex items-center justify-center ring-2 ring-white">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          role="menu"
          aria-label="Notifications drawer"
          className="fixed inset-x-3 top-20 sm:inset-x-auto sm:top-full sm:absolute sm:right-0 sm:mt-2 sm:w-104 bg-white rounded-xl shadow-(--shadow-elevated) border border-slate-200/80 z-50 overflow-hidden"
        >
          {/* Header */}
          <div className="px-3.5 sm:px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <h3 className="text-[15px] font-semibold text-slate-900 truncate">
                Notifications
              </h3>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-lg bg-primary/12 text-primary text-[10px] font-semibold leading-none tabular-nums shrink-0 whitespace-nowrap">
                  {unreadCount} New
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllAsRead}
                  className="inline-flex items-center gap-1 h-8 px-2.5 sm:px-3 rounded-xl border border-border-default bg-white text-[11px] sm:text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
                >
                  <Check size={13} aria-hidden="true" />
                  <span>Mark all read</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleRefresh}
                title="Refresh notifications"
                aria-label="Refresh notifications"
                className="w-8 h-8 rounded-xl border border-border-default bg-white flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
              >
                <RefreshCw
                  size={14}
                  aria-hidden="true"
                  className={isRefreshing ? "animate-spin text-primary" : ""}
                />
              </button>
            </div>
          </div>

          {/* Filter Tabs: All | Unread | Tasks | Projects | DM */}
          <div className="px-3.5 sm:px-4 py-2.5 border-b border-slate-100 bg-white">
            <div
              role="tablist"
              aria-label="Filter notifications"
              className="flex flex-wrap items-center gap-1.5"
            >
              {FILTER_TABS.map((tab) => {
                const isActive = activeTab === tab.id;
                const countSuffix =
                  tab.id === "all" && allNotifications.length > 0
                    ? ` (${allNotifications.length})`
                    : tab.id === "unread" && unreadCount > 0
                      ? ` (${unreadCount})`
                      : "";

                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => handleTabChange(tab.id)}
                    className={`inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-xl text-xs font-semibold whitespace-nowrap border transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30 ${
                      isActive
                        ? "t-surface-primary text-white"
                        : "border-border-default bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900"
                    }`}
                  >
                    {tab.id === "unread" && unreadCount > 0 && !isActive && (
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-primary shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    <span>
                      {tab.label}
                      {countSuffix}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Feed Body (Uniform h-[66px] 2-line Cards) */}
          <ThinScrollbar className="max-h-[60dvh] sm:max-h-96 p-3 space-y-2">
            {isTabLoading ? (
              Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-[66px] px-3 rounded-xl border border-border-default/70 bg-surface-card flex items-center gap-3 animate-pulse"
                >
                  <div className="w-9 h-9 rounded-full bg-surface-subtle shrink-0" />
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="h-3.5 w-40 rounded bg-surface-subtle" />
                      <div className="h-3 w-8 rounded bg-surface-subtle" />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="h-3 w-28 rounded bg-surface-subtle" />
                      <div className="h-4 w-16 rounded-lg bg-surface-subtle" />
                    </div>
                  </div>
                </div>
              ))
            ) : visibleItems.length === 0 ? (
              <div className="p-5 rounded-xl bg-surface-input/70 border border-border-default text-center">
                <div className="w-9 h-9 mx-auto mb-2 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                  <CheckCircle2 size={18} aria-hidden="true" />
                </div>
                <p className="text-xs font-semibold text-slate-800">
                  {activeTab === "unread"
                    ? "You're all caught up"
                    : activeTab === "tasks"
                      ? "No task notifications yet"
                      : activeTab === "projects"
                        ? "No project notifications yet"
                        : activeTab === "dm"
                          ? "No direct messages yet"
                          : "No notifications yet"}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {activeTab === "unread"
                    ? "All unread updates have been cleared."
                    : "Task assignments, project invites, status changes, and messages appear here."}
                </p>
                {activeTab !== "all" && (
                  <button
                    type="button"
                    onClick={() => handleTabChange("all")}
                    className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-border-default text-xs font-semibold text-primary hover:bg-primary-light hover:border-primary/30 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
                  >
                    <span>View all activity</span>
                    <ArrowRight size={12} aria-hidden="true" />
                  </button>
                )}
              </div>
            ) : (
              visibleItems.map((item) => {
                const id = item.id || item._id;
                const isUnread = !item.read && !item.isRead;
                const parsed = parseNotificationCardContent(item);

                return (
                  <div
                    key={id}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleNotificationClick(item)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleNotificationClick(item);
                      }
                    }}
                    className={`h-[66px] w-full text-left px-3 rounded-xl border flex items-center gap-3 transition-colors cursor-pointer group focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30 ${
                      isUnread
                        ? "bg-primary-light/60 border-primary/20 hover:bg-primary-light hover:border-primary/35"
                        : "bg-white border-border-default/80 hover:bg-slate-50/90 hover:border-border-highlight"
                    }`}
                  >
                    {/* Circular Avatar + Mini Badge */}
                    <NotificationAvatarBadge
                      actor={parsed.resolvedActor}
                      meta={parsed.meta}
                    />

                    {/* 2-Line Compact Content */}
                    <div className="flex-1 min-w-0">
                      {/* Line 1: Headline + Relative Time */}
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-semibold text-slate-900 truncate">
                          {parsed.headline}
                        </span>
                        <span className="text-[11px] font-medium text-slate-400 shrink-0 tabular-nums">
                          {formatRelativeTime(item.createdAt)}
                        </span>
                      </div>

                      {/* Line 2: Actor • Action + Context Tag */}
                      <div className="flex items-center justify-between gap-2 mt-1">
                        <span className="text-xs text-slate-500 truncate min-w-0">
                          {parsed.actorLabel} • {parsed.actionLabel}
                        </span>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-lg text-[10px] font-semibold leading-none shrink-0 max-w-36 truncate ${parsed.badgeClass}`}
                          title={parsed.badgeText}
                        >
                          {parsed.badgeText}
                        </span>
                      </div>
                    </div>

                    {/* Right Hover Dismiss + Chevron */}
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => handleDismiss(e, id)}
                        aria-label="Dismiss notification"
                        title="Dismiss notification"
                        className="hidden sm:flex w-5 h-5 rounded-lg items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                      >
                        <X size={12} aria-hidden="true" />
                      </button>
                      <ChevronRight
                        size={14}
                        aria-hidden="true"
                        className="text-slate-300 group-hover:text-primary group-hover:translate-x-0.5 transition-all"
                      />
                    </div>
                  </div>
                );
              })
            )}
          </ThinScrollbar>

          {/* Footer shortcut to full activity history */}
          {activeTab !== "all" && visibleItems.length > 0 && (
            <div className="px-3 py-2 border-t border-slate-100 bg-slate-50/40 flex items-center justify-center">
              <button
                type="button"
                onClick={() => handleTabChange("all")}
                className="w-full py-1.5 rounded-xl text-xs font-semibold text-primary hover:bg-primary-light transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
              >
                <span>View all activity</span>
                <ArrowRight size={12} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export { NotificationDropdown as NotificationsDropdown };
export default NotificationDropdown;
