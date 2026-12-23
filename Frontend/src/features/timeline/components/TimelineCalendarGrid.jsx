import React, {
  useState,
  useMemo,
  useRef,
  useEffect,
  useCallback,
} from "react";
import {
  Calendar,
  ChevronDown,
  ChevronRight,
  CheckCircle2,
  Circle,
  Clock,
  Eye,
  AlertCircle,
  Plus,
  RotateCcw,
  PanelLeftClose,
  PanelLeftOpen,
  ArrowLeft,
  ArrowRight,
  Search,
  SlidersHorizontal,
  X,
  Copy,
  Video,
} from "lucide-react";
import { Avatar } from "../../../shared/components/ui/Avatar.jsx";
import { Button } from "../../../shared/components/ui/Button.jsx";
import { SegmentedTabs } from "../../../shared/components/ui/SegmentedTabs.jsx";
import { TimelineToolbar } from "./TimelineHeader.jsx";
import { TimelineTaskBar } from "./TimelineTaskBar.jsx";
import {
  TimelineMeetingCard,
  isMeetingExpired,
} from "./TimelineMeetingCard.jsx";
import { TimelineTaskHoverCard } from "./TimelineTaskHoverCard.jsx";
import { TimelineFilterPopover } from "./TimelineFilterPopover.jsx";
import { formatDate } from "../../../shared/utils/formatDate.js";
import { showToast } from "../../../shared/utils/toast.js";
import {
  deriveProjectColorTokens,
  DEFAULT_PROJECT_COLOR,
  STANDALONE_TASK_COLOR,
  STATUS_GROUP_ORDER,
  STATUS_GROUP_META,
  normalizeTaskStatus,
  isTaskOverdue,
} from "../utils/timelineColors.js";
import {
  generateTimelineRange,
  calculateTaskPosition,
  DEFAULT_TIMELINE_FILTERS,
} from "../utils/timelineDateUtils.js";

const CALENDAR_TRACK_COLOR = "#f59e0b";

const PRIORITY_BADGE_MAP = {
  URGENT: { letter: "U", cls: "text-rose-600" },
  HIGH: { letter: "H", cls: "text-rose-500" },
  MEDIUM: { letter: "M", cls: "text-amber-500" },
  LOW: { letter: "L", cls: "text-slate-400" },
};

function StatusGlyph({ statusKey, overdue, isMilestone }) {
  if (isMilestone) {
    return (
      <span
        className="w-2.5 h-2.5 rotate-45 rounded-xs bg-primary shrink-0 inline-block"
        title="Milestone"
      />
    );
  }
  if (statusKey === "COMPLETED") {
    return <CheckCircle2 size={14} className="text-emerald-500 shrink-0" />;
  }
  if (overdue) {
    return <AlertCircle size={14} className="text-rose-500 shrink-0" />;
  }
  if (statusKey === "IN_PROGRESS") {
    return <Clock size={14} className="text-primary shrink-0" />;
  }
  if (statusKey === "IN_REVIEW") {
    return <Eye size={14} className="text-amber-500 shrink-0" />;
  }
  return (
    <Circle size={13} className="text-slate-400 fill-slate-300/60 shrink-0" />
  );
}

/**
 * Memoized Grid Background Overlay for a single timeline row.
 */
const TimelineRowGridLines = React.memo(function TimelineRowGridLines({
  intervals,
  viewMode,
  todayPositionPercent,
}) {
  return (
    <>
      <div
        className="absolute inset-0 flex pointer-events-none z-0"
        aria-hidden="true"
      >
        {intervals.map((interval) => (
          <div
            key={interval.id}
            style={
              viewMode === "Quarter" && interval.widthPercent
                ? { width: `${interval.widthPercent}%` }
                : undefined
            }
            className={`h-full border-r border-slate-100/90 ${
              viewMode === "Quarter" ? "shrink-0" : "flex-1"
            } ${
              interval.isCurrentHour
                ? "bg-primary-light/45"
                : interval.isToday && viewMode !== "Day"
                  ? "bg-primary-light/20"
                  : interval.isWeekend
                    ? "bg-slate-50/70"
                    : ""
            }`}
          />
        ))}
      </div>

      {todayPositionPercent !== null && (
        <div
          className="absolute inset-y-0 w-0.5 bg-primary/80 z-5 pointer-events-none"
          style={{ left: `${todayPositionPercent}%` }}
        />
      )}
    </>
  );
});

/**
 * Memoized Single Task Row (Left Work Item + Right 32px Task Bar / Compact Out-of-Range Pill)
 */
const TaskTimelineRow = React.memo(function TaskTimelineRow({
  task,
  colorTokens,
  projectName,
  viewMode,
  intervals,
  todayPositionPercent,
  showWorkItems,
  leftColWidthClass,
  onTaskClick,
  onHoverStart,
  onHoverEnd,
  onJumpToDate,
}) {
  const normStatus = normalizeTaskStatus(task.status);
  const isCompleted = normStatus === "COMPLETED";
  const overdue = !isCompleted && isTaskOverdue(task);
  const isMilestone =
    Boolean(task.isMilestone) ||
    (Boolean(task.isSingleDay) && !task.isAllDay && viewMode !== "Day");
  const prioInfo =
    PRIORITY_BADGE_MAP[String(task.priority || "").toUpperCase()] || null;
  const primaryAssignee =
    Array.isArray(task.assignees) && task.assignees.length > 0
      ? task.assignees[0]
      : task.assignedTo
        ? { name: task.assignedTo }
        : task.creator || null;

  const scheduleTooltip = `Scheduled: ${
    task.startDate ? formatDate(task.startDate) : "No start"
  } – ${task.dueDate ? formatDate(task.dueDate) : "No due"}. Click to jump to date.`;

  return (
    <div className="flex border-b border-slate-100/90 hover:bg-slate-50/70 transition-colors group">
      {showWorkItems && (
        <button
          type="button"
          onClick={() => onTaskClick?.(task)}
          className={`${leftColWidthClass} h-11.5 pl-10 pr-3 flex items-center justify-between gap-2 border-r border-slate-200/80 bg-white group-hover:bg-slate-50 sticky left-0 z-20 shadow-[1px_0_4px_rgba(15,23,42,0.03)] text-left cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40`}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <StatusGlyph
              statusKey={normStatus}
              overdue={overdue}
              isMilestone={isMilestone}
            />
            <span
              className={`text-xs font-medium truncate ${
                isCompleted
                  ? "text-slate-400 line-through"
                  : overdue
                    ? "text-rose-700 group-hover:text-rose-800"
                    : "text-slate-700 group-hover:text-primary"
              }`}
              title={task.title}
            >
              {task.title}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {prioInfo && (
              <span
                className={`text-[10px] font-bold ${prioInfo.cls}`}
                title={`Priority: ${task.priority}`}
              >
                {prioInfo.letter}
              </span>
            )}
            {primaryAssignee && (
              <Avatar
                src={primaryAssignee.avatar}
                name={primaryAssignee.name}
                email={primaryAssignee.email}
                size="xxs"
                className="w-5.5 h-5.5 shrink-0 ring-1 ring-slate-200"
              />
            )}
          </div>
        </button>
      )}

      <div className="flex-1 h-11.5 relative min-w-0 overflow-hidden">
        <TimelineRowGridLines
          intervals={intervals}
          viewMode={viewMode}
          todayPositionPercent={todayPositionPercent}
        />

        {task.isVisible ? (
          <div className="relative z-10 w-full h-full">
            <TimelineTaskBar
              task={task}
              colorTokens={colorTokens}
              projectName={projectName}
              viewMode={viewMode}
              onClick={onTaskClick}
              onHoverStart={onHoverStart}
              onHoverEnd={onHoverEnd}
            />
          </div>
        ) : (
          <div
            className={`relative z-10 flex items-center h-full px-2.5 ${
              task.isOutOfViewBefore ? "justify-start" : "justify-end"
            }`}
          >
            <button
              type="button"
              onClick={() => onJumpToDate?.(task.startDate || task.dueDate)}
              title={scheduleTooltip}
              className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500 hover:text-primary bg-slate-100/80 hover:bg-primary-light/70 border border-slate-200/80 hover:border-primary-subtle px-2 py-0.5 rounded-full transition-colors cursor-pointer"
            >
              {task.isOutOfViewBefore ? (
                <>
                  <ArrowLeft size={10} />
                  <span>Earlier</span>
                </>
              ) : (
                <>
                  <span>Later</span>
                  <ArrowRight size={10} />
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
});

/**
 * Feature Component: TimelineCalendarGrid
 * Layer: features/timeline/components/
 * Responsibility: Unified Timeline Card containing the single-row Toolbar at top
 * and the synchronized Split-Pane Gantt Area below (Left Work Items with My Tasks / My Projects,
 * Search, Filters, GCL Meetings, and Project -> Status -> Task hierarchy).
 */
export const TimelineCalendarGrid = ({
  tasks = [],
  projects = [],
  assignees = [],
  meetings = [],
  calendarSynced = true,
  onlyMine = true,
  onScopeChange,
  filters = DEFAULT_TIMELINE_FILTERS,
  onApplyFilters,
  onFilterChange,
  onResetFilters,
  loading = false,
  error = null,
  viewMode = "Week",
  onViewModeChange,
  anchorDate = new Date(),
  onAnchorDateChange,
  rangeTitle = "",
  onPrev,
  onNext,
  onToday,
  onOpenCreateMeeting,
  currentUserId = "",
  currentUserRole = "",
  onEditMeeting,
  onDeleteMeeting,
  userTimezone = "",
  hasActiveFilters = false,
  onTaskClick,
  onAddTask,
  onJumpToDate,
}) => {
  const [collapsedProjects, setCollapsedProjects] = useState({});
  const [groupExpandedOverrides, setGroupExpandedOverrides] = useState({});
  const [showExpiredMeetings, setShowExpiredMeetings] = useState(false);
  const [showWorkItems, setShowWorkItems] = useState(true);
  const [showFilters, setShowFilters] = useState(false);

  // Restore Work Items sidebar automatically when resizing up to tablet/desktop
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return undefined;
    }
    const mq = window.matchMedia("(min-width: 768px)");
    const handleChange = (e) => {
      if (e.matches) setShowWorkItems(true);
    };
    mq.addEventListener("change", handleChange);
    return () => mq.removeEventListener("change", handleChange);
  }, []);

  const [hoveredData, setHoveredData] = useState(null);
  const hoverTimeoutRef = useRef(null);
  const scrollContainerRef = useRef(null);
  const filterBtnRef = useRef(null);
  const leftHeaderRef = useRef(null);

  const activeChips = useMemo(() => {
    const chips = [];
    if (filters.project && filters.project !== "ALL") {
      const proj = projects.find(
        (p) => String(p.id || p._id) === String(filters.project),
      );
      chips.push({
        key: "project",
        label:
          filters.project === "INDIVIDUAL"
            ? "Individual"
            : proj?.name || "Project",
        resetValue: "ALL",
      });
    }
    if (Array.isArray(filters.statuses) && filters.statuses.length > 0) {
      filters.statuses.forEach((st) => {
        chips.push({
          key: `status-${st}`,
          statusValue: st,
          label: STATUS_GROUP_META[st]?.label || st,
        });
      });
    } else if (filters.status && filters.status !== "ALL") {
      chips.push({
        key: "status",
        label: STATUS_GROUP_META[filters.status]?.label || filters.status,
        resetValue: "ALL",
      });
    }
    if (filters.priority && filters.priority !== "ALL") {
      chips.push({
        key: "priority",
        label: filters.priority,
        resetValue: "ALL",
      });
    }
    if (filters.assignee && filters.assignee !== "ALL") {
      const person = assignees.find(
        (a) => String(a.id) === String(filters.assignee),
      );
      chips.push({
        key: "assignee",
        label:
          filters.assignee === "UNASSIGNED"
            ? "Unassigned"
            : person?.name || "Assignee",
        resetValue: "ALL",
      });
    }
    if (filters.completedMode && filters.completedMode !== "ALL") {
      chips.push({
        key: "completedMode",
        label:
          filters.completedMode === "HIDE"
            ? "Hide Completed"
            : "Completed Only",
        resetValue: "ALL",
      });
    }
    if (filters.overdueOnly) {
      chips.push({
        key: "overdueOnly",
        label: "Overdue",
        resetValue: false,
      });
    }
    if (
      filters.startDate ||
      filters.dueDate ||
      filters.rangeStart ||
      filters.rangeEnd
    ) {
      chips.push({
        key: "dates",
        label: "Date Filter",
        isDates: true,
      });
    }
    return chips;
  }, [filters, projects, assignees]);

  const activeFilterCount = activeChips.length;

  const handleRemoveChip = (chip) => {
    if (chip.statusValue) {
      onFilterChange?.(
        "statuses",
        (filters.statuses || []).filter((s) => s !== chip.statusValue),
      );
    } else if (chip.isDates) {
      onApplyFilters?.({
        ...filters,
        startDate: "",
        dueDate: "",
        rangeStart: "",
        rangeEnd: "",
      });
    } else {
      onFilterChange?.(chip.key, chip.resetValue);
    }
  };

  const {
    intervals,
    monthGroups,
    timelineStart,
    timelineEnd,
    todayPositionPercent,
    currentTimeLabel,
    timezoneLabel,
    primaryHeader,
  } = useMemo(
    () => generateTimelineRange(anchorDate, viewMode, userTimezone),
    [anchorDate, viewMode, userTimezone],
  );

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el || viewMode !== "Day") return;
    const targetHour =
      todayPositionPercent !== null
        ? Math.max(0, new Date().getHours() - 2)
        : 7;
    el.scrollTo({ left: targetHour * 64, behavior: "smooth" });
  }, [viewMode, todayPositionPercent]);

  const positionedMeetings = useMemo(() => {
    if (!calendarSynced || !Array.isArray(meetings) || meetings.length === 0) {
      return [];
    }
    return meetings.map((m) => {
      const startIso = `${m.date}T${m.startTime || "00:00"}:00`;
      const endIso = `${m.date}T${m.endTime || "23:59"}:00`;
      const pos = calculateTaskPosition(
        { startDate: startIso, dueDate: endIso },
        timelineStart,
        timelineEnd,
        viewMode,
      );
      return { ...m, ...pos };
    });
  }, [calendarSynced, meetings, timelineStart, timelineEnd, viewMode]);

  const tracks = useMemo(() => {
    const result = [];

    const buildStatusGroups = (projTasks) => {
      const buckets = {
        TODO: [],
        IN_PROGRESS: [],
        IN_REVIEW: [],
        COMPLETED: [],
      };
      projTasks.forEach((task) => {
        const pos = calculateTaskPosition(
          task,
          timelineStart,
          timelineEnd,
          viewMode,
        );
        const normStatus = normalizeTaskStatus(task.status);
        buckets[normStatus].push({ ...task, ...pos });
      });

      return STATUS_GROUP_ORDER.filter((key) => buckets[key].length > 0).map(
        (key) => {
          const items = buckets[key].sort(
            (a, b) => a.startDate.getTime() - b.startDate.getTime(),
          );
          return {
            statusKey: key,
            meta: STATUS_GROUP_META[key],
            tasks: items,
            count: items.length,
          };
        },
      );
    };

    if (calendarSynced) {
      result.push({
        id: "google-calendar-track",
        title: "Google Calendar & Meetings",
        key: "GCL",
        themeColor: CALENDAR_TRACK_COLOR,
        colorTokens: deriveProjectColorTokens(CALENDAR_TRACK_COLOR),
        statusGroups: [],
        meetingItems: positionedMeetings,
        taskCount: positionedMeetings.length,
        completedCount: 0,
        isCalendar: true,
      });
    }

    projects.forEach((proj) => {
      const pId = proj.id || proj._id;
      const projTheme = proj.themeColor || proj.color || DEFAULT_PROJECT_COLOR;
      const colorTokens = deriveProjectColorTokens(projTheme);

      const projTasks = tasks.filter((t) => {
        const tPId =
          t.projectId ||
          (typeof t.project === "string" ? t.project : null) ||
          t.project?._id ||
          t.project?.id;
        return tPId && (tPId === pId || String(tPId) === String(pId));
      });

      if ((hasActiveFilters || onlyMine) && projTasks.length === 0) return;

      const statusGroups = buildStatusGroups(projTasks);
      const completedCount =
        statusGroups.find((g) => g.statusKey === "COMPLETED")?.count || 0;

      result.push({
        id: String(pId),
        title: proj.name,
        key: proj.key || proj.name?.substring(0, 3).toUpperCase() || "PRJ",
        themeColor: projTheme,
        colorTokens,
        statusGroups,
        taskCount: projTasks.length,
        completedCount,
        isCalendar: false,
      });
    });

    const standaloneTasks = tasks.filter((t) => {
      const tPId =
        t.projectId ||
        (typeof t.project === "string" ? t.project : null) ||
        t.project?._id ||
        t.project?.id;
      return !tPId || t.isIndividual || t.projectName === "Individual Task";
    });

    if (standaloneTasks.length > 0) {
      const statusGroups = buildStatusGroups(standaloneTasks);
      const completedCount =
        statusGroups.find((g) => g.statusKey === "COMPLETED")?.count || 0;

      result.push({
        id: "individual-tasks-track",
        title: "Individual Tasks",
        key: "IND",
        themeColor: STANDALONE_TASK_COLOR,
        colorTokens: deriveProjectColorTokens(STANDALONE_TASK_COLOR),
        statusGroups,
        taskCount: standaloneTasks.length,
        completedCount,
        isCalendar: false,
      });
    }

    return result;
  }, [
    calendarSynced,
    positionedMeetings,
    projects,
    tasks,
    timelineStart,
    timelineEnd,
    viewMode,
    onlyMine,
    hasActiveFilters,
  ]);

  const toggleProjectCollapse = useCallback((trackId) => {
    setCollapsedProjects((prev) => ({ ...prev, [trackId]: !prev[trackId] }));
  }, []);

  const isGroupExpanded = useCallback(
    (trackId, statusKey) => {
      const key = `${trackId}::${statusKey}`;
      if (Object.prototype.hasOwnProperty.call(groupExpandedOverrides, key)) {
        return groupExpandedOverrides[key];
      }
      return statusKey !== "COMPLETED";
    },
    [groupExpandedOverrides],
  );

  const toggleGroupExpand = useCallback((trackId, statusKey) => {
    const key = `${trackId}::${statusKey}`;
    setGroupExpandedOverrides((prev) => {
      const current = Object.prototype.hasOwnProperty.call(prev, key)
        ? prev[key]
        : statusKey !== "COMPLETED";
      return { ...prev, [key]: !current };
    });
  }, []);

  const handleHoverStart = useCallback(
    (task, colorTokens, projectName, anchorRect) => {
      if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
      setHoveredData({ task, colorTokens, projectName, anchorRect });
    },
    [],
  );

  const handleHoverEnd = useCallback(() => {
    hoverTimeoutRef.current = setTimeout(() => setHoveredData(null), 120);
  }, []);

  const handleHoverCardEnter = useCallback(() => {
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
  }, []);

  useEffect(() => {
    const handleScrollOrResize = () => {
      if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
      setHoveredData(null);
    };
    window.addEventListener("scroll", handleScrollOrResize, true);
    window.addEventListener("resize", handleScrollOrResize);
    return () => {
      window.removeEventListener("scroll", handleScrollOrResize, true);
      window.removeEventListener("resize", handleScrollOrResize);
      if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    };
  }, []);

  const handleCopyMeetLink = async (e, link) => {
    e.stopPropagation();
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      showToast.success("Google Meet link copied!");
    } catch {
      showToast.error("Could not copy Meet link.");
    }
  };

  const timelineMinWidthClass = useMemo(() => {
    if (viewMode === "Day") return "min-w-[1120px]";
    if (viewMode === "Month") return "min-w-[960px]";
    return "min-w-[660px]";
  }, [viewMode]);

  const leftColWidthClass = "w-[260px] md:w-[290px] lg:w-[310px] xl:w-[330px]";
  const hasAnyVisibleContent = tracks.some(
    (t) => t.taskCount > 0 || !hasActiveFilters,
  );

  return (
    <section className="bg-white border border-slate-200 rounded-xl shadow-(--shadow-card) overflow-hidden relative">
      {/* Unified Single-Row Toolbar inside top of Card */}
      <TimelineToolbar
        rangeTitle={rangeTitle}
        anchorDate={anchorDate}
        onAnchorDateChange={onAnchorDateChange}
        viewMode={viewMode}
        onViewModeChange={onViewModeChange}
        onPrev={onPrev}
        onNext={onNext}
        onToday={onToday}
        onOpenCreateMeeting={onOpenCreateMeeting}
        onAddTask={onAddTask}
      />

      {/* Mobile Work Items Panel Toggle */}
      <div className="md:hidden flex items-center justify-between px-3.5 py-2 bg-slate-50 border-b border-slate-200/80">
        <button
          type="button"
          onClick={() => setShowWorkItems((prev) => !prev)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-primary px-2.5 py-1 rounded-lg bg-white border border-slate-200/90 cursor-pointer"
        >
          {showWorkItems ? (
            <>
              <PanelLeftClose size={14} />
              <span>Hide Work Items</span>
            </>
          ) : (
            <>
              <PanelLeftOpen size={14} />
              <span>Show Work Items</span>
            </>
          )}
        </button>
        <span className="text-[11px] font-medium text-slate-400">
          Swipe grid →
        </span>
      </div>

      {loading && tracks.length === 0 ? (
        <div className="p-6 space-y-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="flex items-center gap-4">
              <div className="w-64 h-9 bg-slate-100 rounded-xl animate-pulse shrink-0" />
              <div className="flex-1 h-9 bg-slate-50 border border-dashed border-slate-200 rounded-xl animate-pulse" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="p-10 text-center bg-rose-50/50">
          <AlertCircle size={34} className="mx-auto text-rose-500 mb-2" />
          <h3 className="text-sm font-bold text-slate-800">
            Failed to load schedule timeline
          </h3>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            {error}
          </p>
        </div>
      ) : (
        <div
          ref={scrollContainerRef}
          className="overflow-auto min-h-120 max-h-[76vh] select-none relative"
        >
          <div className="min-w-full w-max">
            {/* Sticky Split-Pane Header Row */}
            <div className="flex border-b border-slate-200/90 bg-white sticky top-0 z-30 shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
              {/* Left Sticky Header Cell: My Tasks | My Projects + Search + Filters + Chips */}
              {showWorkItems && (
                <div
                  ref={leftHeaderRef}
                  className={`${leftColWidthClass} p-3 border-r border-slate-200/80 sticky left-0 z-40 bg-white shadow-[1px_0_4px_rgba(15,23,42,0.04)] shrink-0 space-y-2`}
                >
                  <SegmentedTabs
                    ariaLabel="Schedule visibility scope"
                    fullWidthGrid
                    roundedClass="rounded-xl"
                    tabRoundedClass="rounded-lg"
                    className="w-full"
                    activeTab={onlyMine ? "mine" : "projects"}
                    onChange={(tabId) => onScopeChange?.(tabId === "mine")}
                    tabs={[
                      { id: "mine", label: "My Tasks" },
                      { id: "projects", label: "My Projects" },
                    ]}
                  />

                  <div className="flex items-center gap-1.5">
                    <div className="relative flex-1 min-w-0">
                      <Search
                        size={13}
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                      />
                      <input
                        type="text"
                        value={filters.search}
                        onChange={(e) =>
                          onFilterChange?.("search", e.target.value)
                        }
                        placeholder="Search tasks..."
                        className="w-full h-8.5 pl-8 pr-2.5 text-xs bg-slate-50 border border-slate-200/90 rounded-lg text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                      />
                    </div>

                    <div className="relative shrink-0">
                      <button
                        ref={filterBtnRef}
                        type="button"
                        onClick={() => setShowFilters((prev) => !prev)}
                        aria-expanded={showFilters}
                        aria-haspopup="dialog"
                        className={`h-8.5 px-2.5 rounded-lg border inline-flex items-center gap-1.5 text-xs font-semibold transition-all cursor-pointer ${
                          showFilters || activeFilterCount > 0
                            ? "border-primary/40 bg-primary-light/80 text-primary"
                            : "bg-white border-slate-200/90 text-slate-700 hover:border-primary/30 hover:text-primary"
                        }`}
                      >
                        <SlidersHorizontal size={12} />
                        <span>Filters</span>
                        {activeFilterCount > 0 && (
                          <span className="inline-flex items-center justify-center min-w-4 h-4 px-1 rounded-full bg-primary text-white text-[10px] font-bold tabular-nums">
                            {activeFilterCount}
                          </span>
                        )}
                      </button>

                      <TimelineFilterPopover
                        isOpen={showFilters}
                        onClose={() => setShowFilters(false)}
                        filters={filters}
                        onApply={(next) => onApplyFilters?.(next)}
                        onReset={onResetFilters}
                        projects={projects}
                        assignees={assignees}
                        anchorRef={filterBtnRef}
                        containerRef={leftHeaderRef}
                      />
                    </div>
                  </div>

                  {activeChips.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1 pt-0.5">
                      {activeChips.map((chip) => (
                        <span
                          key={chip.key}
                          className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-full bg-primary-light border border-primary-subtle text-primary-hover text-[10px] font-semibold"
                        >
                          <span>{chip.label}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveChip(chip)}
                            aria-label={`Remove ${chip.label} filter`}
                            className="w-3.5 h-3.5 rounded-full hover:bg-primary/15 flex items-center justify-center cursor-pointer"
                          >
                            <X size={9} />
                          </button>
                        </span>
                      ))}
                      <button
                        type="button"
                        onClick={onResetFilters}
                        className="text-[10px] font-semibold text-slate-500 hover:text-slate-800 px-1.5 py-0.5 rounded hover:bg-slate-100 cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Right Sticky Date / Hour Header — Unified 2-row architecture across all 4 views */}
              <div
                className={`flex-1 ${timelineMinWidthClass} min-h-23 flex flex-col justify-between relative bg-[#FAFBFD]`}
              >
                {viewMode === "Quarter" && monthGroups.length > 0 ? (
                  <div className="h-7.5 flex border-b border-slate-200/70 bg-white/90 shrink-0">
                    {monthGroups.map((mg) => (
                      <div
                        key={mg.id}
                        style={{ width: `${mg.widthPercent}%` }}
                        className="px-2 flex items-center justify-center text-[11px] font-bold text-slate-700 border-r border-slate-200/70 shrink-0"
                      >
                        {mg.label} {mg.year}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="h-7.5 px-4 border-b border-slate-200/70 bg-white/90 flex items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-800">
                        {primaryHeader}
                      </span>
                      {viewMode === "Day" && todayPositionPercent !== null && (
                        <span className="text-[10px] font-bold text-primary bg-primary-light px-2 py-0.5 rounded-full">
                          Today · {currentTimeLabel}
                        </span>
                      )}
                      {viewMode === "Week" && (
                        <span className="text-[10px] font-medium text-slate-500">
                          14-day window
                        </span>
                      )}
                      {viewMode === "Month" && (
                        <span className="text-[10px] font-medium text-slate-500">
                          {intervals.length} days
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] font-semibold text-slate-400 uppercase">
                      {viewMode === "Day" ? timezoneLabel : viewMode}
                    </span>
                  </div>
                )}

                <div className="flex-1 flex divide-x divide-slate-200/60 relative items-center">
                  {intervals.map((interval) => (
                    <div
                      key={interval.id}
                      style={
                        viewMode === "Quarter" && interval.widthPercent
                          ? { width: `${interval.widthPercent}%` }
                          : undefined
                      }
                      className={`h-full flex flex-col items-center justify-center py-2 px-1 text-center transition-colors overflow-hidden min-w-0 ${
                        viewMode === "Quarter" ? "shrink-0" : "flex-1"
                      } ${
                        interval.isCurrentHour
                          ? "bg-primary-light/85"
                          : interval.isToday && viewMode !== "Day"
                            ? "bg-primary-light/30"
                            : interval.isWeekend
                              ? "bg-slate-50/70"
                              : ""
                      }`}
                    >
                      {viewMode === "Day" ? (
                        <span
                          className={`text-[11px] font-semibold tabular-nums whitespace-nowrap px-1.5 py-0.5 rounded-md ${
                            interval.isCurrentHour
                              ? "bg-primary text-white shadow-2xs"
                              : "text-slate-600"
                          }`}
                        >
                          {interval.label}
                        </span>
                      ) : viewMode === "Quarter" ? (
                        <>
                          <span
                            className={`text-[10px] font-bold uppercase tracking-tight leading-none px-1.5 py-0.5 rounded-full ${
                              interval.isToday
                                ? "bg-primary text-white shadow-xs"
                                : "text-slate-500"
                            }`}
                          >
                            {interval.label}
                          </span>
                          <span
                            title={interval.subLabel}
                            className="mt-1 text-[10px] font-medium text-slate-600 tabular-nums truncate max-w-full leading-tight"
                          >
                            {interval.subLabel}
                          </span>
                        </>
                      ) : (
                        <>
                          <span
                            className={`text-[10px] font-bold uppercase tracking-tight leading-none ${
                              interval.isToday
                                ? "text-primary"
                                : "text-slate-400"
                            }`}
                          >
                            {interval.label}
                          </span>
                          <span
                            className={`mt-1.5 inline-flex items-center justify-center text-xs font-bold tabular-nums whitespace-nowrap leading-none ${
                              interval.isToday
                                ? "w-6.5 h-6.5 rounded-full bg-primary text-white shadow-xs"
                                : "text-slate-700"
                            }`}
                          >
                            {interval.subLabel}
                          </span>
                        </>
                      )}
                    </div>
                  ))}

                  {todayPositionPercent !== null && (
                    <div
                      className="absolute -bottom-1.25 w-2.5 h-2.5 -ml-1.25 rounded-full bg-primary shadow-[0_0_0_3px_rgba(63,150,253,0.22)] z-20 pointer-events-none"
                      style={{ left: `${todayPositionPercent}%` }}
                      title={`Current time: ${currentTimeLabel}`}
                    />
                  )}
                </div>
              </div>
            </div>

            {tracks.length > 0 && hasAnyVisibleContent ? (
              <div className="divide-y divide-slate-200/70">
                {tracks.map((track) => {
                  const isProjectCollapsed = Boolean(
                    collapsedProjects[track.id],
                  );
                  const isEmptyProject =
                    track.taskCount === 0 && !track.isCalendar;

                  return (
                    <div key={track.id} className="bg-white">
                      {/* 42px Project Header Row */}
                      <div
                        className={`flex transition-colors border-b border-slate-200/70 ${
                          track.isCalendar
                            ? "bg-amber-50/45 hover:bg-amber-50/80"
                            : "bg-slate-50/75 hover:bg-slate-100/70"
                        }`}
                      >
                        {showWorkItems && (
                          <div
                            className={`${leftColWidthClass} h-10.5 px-3 flex items-center justify-between border-r border-slate-200/80 sticky left-0 z-20 shadow-[1px_0_4px_rgba(15,23,42,0.03)] shrink-0 ${
                              track.isCalendar
                                ? "bg-amber-50/70"
                                : "bg-slate-50"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                !isEmptyProject &&
                                toggleProjectCollapse(track.id)
                              }
                              disabled={isEmptyProject}
                              className={`flex items-center gap-2 min-w-0 flex-1 text-left ${
                                isEmptyProject
                                  ? "cursor-default"
                                  : "cursor-pointer group"
                              }`}
                            >
                              <span className="w-4 h-4 flex items-center justify-center text-slate-400 group-hover:text-slate-700 shrink-0">
                                {isEmptyProject ? null : isProjectCollapsed ? (
                                  <ChevronRight size={14} />
                                ) : (
                                  <ChevronDown size={14} />
                                )}
                              </span>
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: track.themeColor }}
                              />
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                                  track.isCalendar
                                    ? "bg-white border border-amber-200/80 text-amber-800"
                                    : "bg-white border border-slate-200/90 text-slate-600"
                                }`}
                              >
                                {track.key}
                              </span>
                              <h4
                                className="font-bold text-xs text-slate-900 truncate"
                                title={track.title}
                              >
                                {track.title}
                              </h4>
                            </button>

                            <span className="text-[10px] font-semibold text-slate-500 bg-white border border-slate-200/80 px-2 py-0.5 rounded-full shrink-0 ml-2 tabular-nums">
                              {track.isCalendar
                                ? track.taskCount
                                : track.taskCount === 0
                                  ? "0"
                                  : `${track.completedCount}/${track.taskCount}`}
                            </span>
                          </div>
                        )}

                        <div
                          className={`flex-1 ${timelineMinWidthClass} h-10.5 relative`}
                        >
                          <TimelineRowGridLines
                            intervals={intervals}
                            viewMode={viewMode}
                            todayPositionPercent={todayPositionPercent}
                          />
                          {isEmptyProject ? (
                            <div className="relative z-10 flex items-center px-3 h-full text-[11px] text-slate-400">
                              No tasks
                            </div>
                          ) : isProjectCollapsed ? (
                            <div className="relative z-10 flex items-center px-3 h-full text-[11px] text-slate-400">
                              {track.taskCount}{" "}
                              {track.taskCount === 1 ? "item" : "items"}{" "}
                              collapsed
                            </div>
                          ) : null}
                        </div>
                      </div>

                      {/* Google Calendar & Meetings Rows */}
                      {track.isCalendar &&
                        !isProjectCollapsed &&
                        track.meetingItems?.length === 0 && (
                          <div className="flex border-b border-slate-100/90">
                            {showWorkItems && (
                              <div
                                className={`${leftColWidthClass} h-10 pl-9 pr-3 flex items-center justify-between gap-2 border-r border-slate-200/80 bg-white sticky left-0 z-20 shrink-0 text-[11px] italic text-slate-400`}
                              >
                                <span>No meetings scheduled</span>
                                {onOpenCreateMeeting && (
                                  <button
                                    type="button"
                                    onClick={onOpenCreateMeeting}
                                    className="not-italic text-[10px] font-semibold text-amber-700 hover:text-amber-800 hover:underline cursor-pointer"
                                  >
                                    + Schedule
                                  </button>
                                )}
                              </div>
                            )}
                            <div
                              className={`flex-1 ${timelineMinWidthClass} h-10 relative`}
                            >
                              <TimelineRowGridLines
                                intervals={intervals}
                                viewMode={viewMode}
                                todayPositionPercent={todayPositionPercent}
                              />
                            </div>
                          </div>
                        )}

                      {track.isCalendar &&
                        !isProjectCollapsed &&
                        track.meetingItems &&
                        track.meetingItems.length > 0 &&
                        (() => {
                          const activeMeetings = track.meetingItems.filter(
                            (m) => !isMeetingExpired(m),
                          );
                          const expiredMeetings = track.meetingItems.filter(
                            (m) => isMeetingExpired(m),
                          );

                          const renderMeetingRow = (meeting) => {
                            const creatorId = String(
                              meeting.createdBy?.id ||
                                meeting.createdBy?._id ||
                                meeting.createdBy ||
                                "",
                            );
                            const canManage =
                              Boolean(
                                currentUserId &&
                                creatorId === String(currentUserId),
                              ) ||
                              String(currentUserRole || "").toLowerCase() ===
                                "admin";
                            const expired = isMeetingExpired(meeting);
                            return (
                              <div
                                key={meeting.id || meeting._id}
                                className={`flex border-b border-slate-100/90 transition-colors ${
                                  expired
                                    ? "bg-slate-50/40"
                                    : "hover:bg-amber-50/35"
                                }`}
                              >
                                {showWorkItems && (
                                  <div
                                    className={`${leftColWidthClass} h-18 pl-8 pr-3 flex items-center justify-between gap-2 border-r border-slate-200/80 bg-white sticky left-0 z-20 shrink-0`}
                                  >
                                    <div className="flex items-center gap-2 min-w-0 flex-1">
                                      <img
                                        src="/Google_Meet_icon.svg"
                                        alt="Google Meet"
                                        className={`w-4 h-4 shrink-0 ${expired ? "grayscale opacity-60" : ""}`}
                                      />
                                      <span
                                        className={`text-xs font-medium truncate ${
                                          expired
                                            ? "text-slate-400 line-through"
                                            : "text-slate-800"
                                        }`}
                                        title={meeting.title}
                                      >
                                        {meeting.title}
                                      </span>
                                    </div>
                                    {meeting.meetLink &&
                                      (expired ? (
                                        <span className="h-6 px-2 rounded-md bg-slate-200 text-slate-500 text-[10px] font-semibold inline-flex items-center select-none shrink-0">
                                          Expired
                                        </span>
                                      ) : (
                                        <div className="flex items-center gap-1.5 shrink-0">
                                          <button
                                            type="button"
                                            onClick={(e) =>
                                              handleCopyMeetLink(
                                                e,
                                                meeting.meetLink,
                                              )
                                            }
                                            title="Copy Google Meet link"
                                            className="p-1 rounded hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer"
                                          >
                                            <Copy size={12} />
                                          </button>
                                          <a
                                            href={meeting.meetLink}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="h-6 px-2 rounded-md bg-amber-400/90 hover:bg-amber-400 text-amber-950 text-[10px] font-semibold inline-flex items-center transition-colors"
                                          >
                                            Join
                                          </a>
                                        </div>
                                      ))}
                                  </div>
                                )}

                                <div
                                  className={`flex-1 ${timelineMinWidthClass} h-18 relative`}
                                >
                                  <TimelineRowGridLines
                                    intervals={intervals}
                                    viewMode={viewMode}
                                    todayPositionPercent={todayPositionPercent}
                                  />
                                  {meeting.isVisible ? (
                                    <TimelineMeetingCard
                                      meeting={meeting}
                                      leftPercent={meeting.leftPercent}
                                      widthPercent={meeting.widthPercent}
                                      canManage={canManage}
                                      onEdit={onEditMeeting}
                                      onDelete={onDeleteMeeting}
                                    />
                                  ) : (
                                    <div
                                      className={`relative z-10 flex items-center h-full px-2.5 ${
                                        meeting.isOutOfViewBefore
                                          ? "justify-start"
                                          : "justify-end"
                                      }`}
                                    >
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onJumpToDate?.(meeting.date)
                                        }
                                        className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-800 hover:text-amber-900 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full cursor-pointer"
                                      >
                                        {meeting.isOutOfViewBefore ? (
                                          <>
                                            <ArrowLeft size={10} />
                                            <span>Earlier</span>
                                          </>
                                        ) : (
                                          <>
                                            <span>Later</span>
                                            <ArrowRight size={10} />
                                          </>
                                        )}
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          };

                          return (
                            <>
                              {activeMeetings.length === 0 && (
                                <div className="flex border-b border-slate-100/90">
                                  {showWorkItems && (
                                    <div
                                      className={`${leftColWidthClass} h-9.5 pl-9 pr-3 flex items-center justify-between gap-2 border-r border-slate-200/80 bg-white sticky left-0 z-20 shrink-0 text-[11px] italic text-slate-400`}
                                    >
                                      <span>No upcoming meetings</span>
                                      {onOpenCreateMeeting && (
                                        <button
                                          type="button"
                                          onClick={onOpenCreateMeeting}
                                          className="not-italic text-[10px] font-semibold text-amber-700 hover:text-amber-800 hover:underline cursor-pointer"
                                        >
                                          + Schedule
                                        </button>
                                      )}
                                    </div>
                                  )}
                                  <div
                                    className={`flex-1 ${timelineMinWidthClass} h-9.5 relative`}
                                  >
                                    <TimelineRowGridLines
                                      intervals={intervals}
                                      viewMode={viewMode}
                                      todayPositionPercent={
                                        todayPositionPercent
                                      }
                                    />
                                  </div>
                                </div>
                              )}

                              {activeMeetings.map(renderMeetingRow)}

                              {expiredMeetings.length > 0 && (
                                <>
                                  <div
                                    onClick={() =>
                                      setShowExpiredMeetings((prev) => !prev)
                                    }
                                    role="button"
                                    tabIndex={0}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter" || e.key === " ") {
                                        e.preventDefault();
                                        setShowExpiredMeetings((prev) => !prev);
                                      }
                                    }}
                                    className="flex border-b border-slate-100/90 bg-slate-50/70 hover:bg-slate-100/70 cursor-pointer transition-colors"
                                  >
                                    {showWorkItems && (
                                      <div
                                        className={`${leftColWidthClass} h-8 pl-8 pr-3 flex items-center gap-1.5 border-r border-slate-200/80 bg-slate-50/90 sticky left-0 z-20 shrink-0`}
                                      >
                                        {showExpiredMeetings ? (
                                          <ChevronDown
                                            size={13}
                                            className="text-slate-400 shrink-0"
                                          />
                                        ) : (
                                          <ChevronRight
                                            size={13}
                                            className="text-slate-400 shrink-0"
                                          />
                                        )}
                                        <span className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-500">
                                          Expired
                                        </span>
                                        <span className="text-[10px] font-semibold text-slate-500 bg-slate-200/80 px-1.5 py-0.5 rounded-full leading-none tabular-nums">
                                          {expiredMeetings.length}
                                        </span>
                                      </div>
                                    )}
                                    <div
                                      className={`flex-1 ${timelineMinWidthClass} h-8 relative`}
                                    >
                                      <TimelineRowGridLines
                                        intervals={intervals}
                                        viewMode={viewMode}
                                        todayPositionPercent={
                                          todayPositionPercent
                                        }
                                      />
                                      {!showExpiredMeetings && (
                                        <div className="relative z-10 flex items-center px-3 h-full text-[10.5px] text-slate-400">
                                          {expiredMeetings.length}{" "}
                                          {expiredMeetings.length === 1
                                            ? "expired meeting"
                                            : "expired meetings"}{" "}
                                          hidden
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                  {showExpiredMeetings &&
                                    expiredMeetings.map(renderMeetingRow)}
                                </>
                              )}
                            </>
                          );
                        })()}

                      {/* Status Groups & Child Tasks */}
                      {!track.isCalendar &&
                        !isProjectCollapsed &&
                        track.statusGroups.map((group) => {
                          const expanded = isGroupExpanded(
                            track.id,
                            group.statusKey,
                          );

                          return (
                            <div key={`${track.id}-${group.statusKey}`}>
                              {/* 34px Status Group Row */}
                              <div className="flex bg-slate-50/40 hover:bg-slate-100/50 transition-colors border-b border-slate-100">
                                {showWorkItems && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      toggleGroupExpand(
                                        track.id,
                                        group.statusKey,
                                      )
                                    }
                                    className={`${leftColWidthClass} h-8.5 pl-7 pr-3 flex items-center justify-between gap-2 border-r border-slate-200/80 bg-white sticky left-0 z-20 shadow-[1px_0_4px_rgba(15,23,42,0.02)] text-left cursor-pointer shrink-0`}
                                  >
                                    <span className="flex items-center gap-2 min-w-0">
                                      {expanded ? (
                                        <ChevronDown
                                          size={12}
                                          className="text-slate-400 shrink-0"
                                        />
                                      ) : (
                                        <ChevronRight
                                          size={12}
                                          className="text-slate-400 shrink-0"
                                        />
                                      )}
                                      <span
                                        className={`w-2 h-2 rounded-full shrink-0 ${group.meta.dotClass}`}
                                      />
                                      <span
                                        className={`text-[11px] font-semibold truncate ${group.meta.textClass}`}
                                      >
                                        {group.meta.label}
                                      </span>
                                    </span>
                                    <span
                                      className={`text-[10px] font-semibold px-1.5 py-0 rounded-full border tabular-nums ${group.meta.badgeClass}`}
                                    >
                                      {group.count}
                                    </span>
                                  </button>
                                )}

                                <div
                                  className={`flex-1 ${timelineMinWidthClass} h-8.5 relative`}
                                >
                                  <TimelineRowGridLines
                                    intervals={intervals}
                                    viewMode={viewMode}
                                    todayPositionPercent={todayPositionPercent}
                                  />
                                  {!expanded && (
                                    <div className="relative z-10 flex items-center px-3 h-full text-[10px] text-slate-400">
                                      {group.count}{" "}
                                      {group.meta.label.toLowerCase()}{" "}
                                      {group.count === 1 ? "task" : "tasks"}
                                    </div>
                                  )}
                                </div>
                              </div>

                              {expanded &&
                                group.tasks.map((task) => (
                                  <TaskTimelineRow
                                    key={task.id || task._id}
                                    task={task}
                                    colorTokens={track.colorTokens}
                                    projectName={track.title}
                                    viewMode={viewMode}
                                    intervals={intervals}
                                    todayPositionPercent={todayPositionPercent}
                                    showWorkItems={showWorkItems}
                                    leftColWidthClass={leftColWidthClass}
                                    onTaskClick={onTaskClick}
                                    onHoverStart={handleHoverStart}
                                    onHoverEnd={handleHoverEnd}
                                    onJumpToDate={onJumpToDate}
                                  />
                                ))}
                            </div>
                          );
                        })}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-12 text-center bg-slate-50/40 rounded-2xl border border-dashed border-slate-200 m-4">
                <div className="w-12 h-12 rounded-xl bg-primary-light border border-primary-subtle text-primary flex items-center justify-center mx-auto mb-3 shadow-xs">
                  <Calendar size={22} />
                </div>
                <h3 className="text-base font-bold text-slate-800">
                  {hasActiveFilters
                    ? "No tasks match your filters"
                    : "No Timeline Milestones Found"}
                </h3>
                <p className="text-xs text-slate-500 mt-1.5 max-w-md mx-auto leading-relaxed">
                  {hasActiveFilters
                    ? "Try adjusting or resetting your active filters to view tasks and milestones."
                    : "There are no tasks scheduled yet. Create a milestone with start and due dates to track it on the timeline."}
                </p>
                <div className="flex items-center justify-center gap-2.5 mt-4">
                  {hasActiveFilters && onResetFilters && (
                    <Button
                      variant="outline"
                      size="md"
                      leftIcon={RotateCcw}
                      onClick={onResetFilters}
                    >
                      Reset Filters
                    </Button>
                  )}
                  {onAddTask && (
                    <Button
                      variant="primary"
                      size="md"
                      leftIcon={Plus}
                      onClick={onAddTask}
                    >
                      Create Milestone
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {hoveredData && (
        <TimelineTaskHoverCard
          task={hoveredData.task}
          colorTokens={hoveredData.colorTokens}
          projectName={hoveredData.projectName}
          anchorRect={hoveredData.anchorRect}
          onOpenDetails={onTaskClick}
          onMouseEnter={handleHoverCardEnter}
          onMouseLeave={handleHoverEnd}
        />
      )}
    </section>
  );
};

export default TimelineCalendarGrid;
