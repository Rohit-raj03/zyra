import React, { useState, useMemo, useRef, useEffect } from "react";
import {
  Calendar,
  FolderKanban,
  ChevronDown,
  ChevronRight,
  CheckCircle2,
  Circle,
  Clock,
  Sparkles,
  AlertCircle,
  Plus,
} from "lucide-react";
import { Card } from "../../../shared/components/ui/Card.jsx";
import { Avatar } from "../../../shared/components/ui/Avatar.jsx";
import { TimelineTaskBar } from "./TimelineTaskBar.jsx";
import { TimelineTaskHoverCard } from "./TimelineTaskHoverCard.jsx";
import { Button } from "../../../shared/components/ui/Button.jsx";
import {
  deriveProjectColorTokens,
  DEFAULT_PROJECT_COLOR,
  STANDALONE_TASK_COLOR,
} from "../utils/timelineColors.js";
import {
  generateTimelineRange,
  packTasksIntoSubRows,
} from "../utils/timelineDateUtils.js";

/**
 * Feature Component: TimelineCalendarGrid
 * Layer: features/timeline/components/
 * Responsibility: Premium, professional Gantt timeline with project-inherited color tokens,
 * vertical grid alignment, live Today line, non-overlapping task packing, floating hover overview,
 * and direct task detail modal interaction.
 */
export const TimelineCalendarGrid = ({
  tasks = [],
  projects = [],
  loading = false,
  error = null,
  viewMode = "Day",
  anchorDate = new Date(),
  onTaskClick,
  onAddTask,
}) => {
  // Collapsed project tracks state
  const [collapsedTracks, setCollapsedTracks] = useState({});

  // Floating hover card state
  const [hoveredData, setHoveredData] = useState(null); // { task, colorTokens, projectName, anchorRect }
  const hoverTimeoutRef = useRef(null);

  // Generate date intervals and bounds
  const { intervals, timelineStart, timelineEnd, todayPositionPercent } =
    useMemo(() => {
      return generateTimelineRange(anchorDate, viewMode);
    }, [anchorDate, viewMode]);

  // Group tasks by project track
  const tracks = useMemo(() => {
    const result = [];

    // 1. Tracks for existing projects
    projects.forEach((proj) => {
      const pId = proj.id || proj._id;
      const projTheme = proj.themeColor || proj.color || DEFAULT_PROJECT_COLOR;
      const colorTokens = deriveProjectColorTokens(projTheme);

      // Filter tasks belonging to this project
      const projTasks = tasks.filter((t) => {
        const tPId =
          t.projectId ||
          (typeof t.project === "string" ? t.project : null) ||
          t.project?._id ||
          t.project?.id;
        return tPId && (tPId === pId || String(tPId) === String(pId));
      });

      // Pack tasks into non-overlapping sub-rows & flatten ordered positioned tasks for Jira-style 1-row-per-task view
      const { subRows, subRowCount, allPositionedTasks } = packTasksIntoSubRows(
        projTasks,
        timelineStart,
        timelineEnd,
      );

      const completedCount = projTasks.filter((t) => {
        const st = (t.status || "").toUpperCase();
        return st === "COMPLETED" || st === "DONE";
      }).length;

      result.push({
        id: pId,
        title: proj.name,
        category: proj.category || "General",
        key: proj.key || proj.name.substring(0, 3).toUpperCase(),
        themeColor: projTheme,
        colorTokens,
        subRows,
        subRowCount,
        tasks: allPositionedTasks,
        taskCount: projTasks.length,
        completedCount,
        isIndividual: false,
      });
    });

    // 2. Standalone / Individual tasks track
    const standaloneTasks = tasks.filter((t) => {
      const tPId =
        t.projectId ||
        (typeof t.project === "string" ? t.project : null) ||
        t.project?._id ||
        t.project?.id;
      return !tPId || t.isIndividual || t.projectName === "Individual Task";
    });

    if (standaloneTasks.length > 0) {
      const colorTokens = deriveProjectColorTokens(STANDALONE_TASK_COLOR);
      const { subRows, subRowCount, allPositionedTasks } = packTasksIntoSubRows(
        standaloneTasks,
        timelineStart,
        timelineEnd,
      );

      const completedCount = standaloneTasks.filter((t) => {
        const st = (t.status || "").toUpperCase();
        return st === "COMPLETED" || st === "DONE";
      }).length;

      result.push({
        id: "individual-tasks-track",
        title: "Individual Tasks",
        category: "Personal & Unassigned",
        key: "IND",
        themeColor: STANDALONE_TASK_COLOR,
        colorTokens,
        subRows,
        subRowCount,
        tasks: allPositionedTasks,
        taskCount: standaloneTasks.length,
        completedCount,
        isIndividual: true,
      });
    }

    return result;
  }, [projects, tasks, timelineStart, timelineEnd]);

  const toggleTrackCollapse = (trackId) => {
    setCollapsedTracks((prev) => ({
      ...prev,
      [trackId]: !prev[trackId],
    }));
  };

  // Hover handlers with debounce / anti-flicker protection
  const handleHoverStart = (task, colorTokens, projectName, anchorRect) => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
    }
    setHoveredData({
      task,
      colorTokens,
      projectName,
      anchorRect,
    });
  };

  const handleHoverEnd = () => {
    hoverTimeoutRef.current = setTimeout(() => {
      setHoveredData(null);
    }, 120);
  };

  const handleHoverCardEnter = () => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
    }
  };

  const handleHoverCardLeave = () => {
    handleHoverEnd();
  };

  // Close floating hover card immediately on scroll or resize to prevent orphaned tooltips
  useEffect(() => {
    const handleScrollOrResize = () => {
      if (hoverTimeoutRef.current) {
        clearTimeout(hoverTimeoutRef.current);
      }
      setHoveredData(null);
    };

    window.addEventListener("scroll", handleScrollOrResize, true);
    window.addEventListener("resize", handleScrollOrResize);
    return () => {
      window.removeEventListener("scroll", handleScrollOrResize, true);
      window.removeEventListener("resize", handleScrollOrResize);
      if (hoverTimeoutRef.current) {
        clearTimeout(hoverTimeoutRef.current);
      }
    };
  }, []);

  // Skeleton loading state
  if (loading && tracks.length === 0) {
    return (
      <Card className="p-0 overflow-hidden">
        <div className="p-6 border-b border-slate-100 flex items-center justify-between">
          <div className="h-5 w-48 bg-slate-100 rounded-lg animate-pulse" />
          <div className="h-5 w-32 bg-slate-100 rounded-lg animate-pulse" />
        </div>
        <div className="p-8 space-y-6">
          {[1, 2, 3].map((n) => (
            <div key={n} className="flex items-center gap-4">
              <div className="w-48 h-10 bg-slate-100 rounded-xl animate-pulse shrink-0" />
              <div className="flex-1 h-10 bg-slate-50 border border-dashed border-slate-200 rounded-xl animate-pulse" />
            </div>
          ))}
        </div>
      </Card>
    );
  }

  // Error state
  if (error) {
    return (
      <Card className="p-12 text-center bg-rose-50/50 border border-rose-200/80 rounded-2xl shadow-[0_2px_10px_-2px_rgba(15,23,42,0.04)]">
        <AlertCircle size={36} className="mx-auto text-rose-500 mb-2" />
        <h3 className="text-sm font-bold text-slate-800">
          Failed to load schedule timeline
        </h3>
        <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">{error}</p>
      </Card>
    );
  }

  const hasAnyTasks = tracks.some((t) => t.taskCount > 0);

  return (
    <Card className="p-0 overflow-hidden relative rounded-2xl border-slate-200/90 shadow-[0_2px_10px_-2px_rgba(15,23,42,0.04)]">
      {/* Mobile Horizontal Scroll Affordance Banner */}
      <div className="md:hidden flex items-center justify-between px-4 py-2 bg-primary-light/80 border-b border-primary-subtle text-[11px] font-semibold text-primary">
        <span className="flex items-center gap-1.5">
          <Sparkles size={13} className="text-primary shrink-0" />
          <span>Swipe horizontally to view full schedule timeline</span>
        </span>
        <span className="text-[10px] text-slate-500 uppercase tracking-wider font-bold">
          Scroll →
        </span>
      </div>

      {tracks.length > 0 && hasAnyTasks ? (
        <div className="overflow-x-auto select-none">
          <div className="min-w-225 lg:min-w-275">
            {/* Header Row: Jira-style Left Work Items + Right Timeline Date Intervals */}
            <div className="grid grid-cols-12 border-b border-slate-200/90 bg-[#F8FAFC]">
              {/* Left Column Header (Sticky on horizontal scroll) */}
              <div className="col-span-4 lg:col-span-4 p-3 px-4 text-[11px] font-bold text-slate-600 uppercase tracking-wider flex items-center justify-between border-r border-slate-200/80 sticky left-0 z-20 bg-[#F8FAFC] shadow-[1px_0_4px_rgba(0,0,0,0.03)]">
                <span className="flex items-center gap-2">
                  <FolderKanban size={14} className="text-primary shrink-0" />
                  <span>Work Items</span>
                </span>
                <span className="text-[10px] text-slate-500 font-semibold px-2 py-0.5 rounded-full bg-white border border-slate-200/80 tabular-nums">
                  {tasks.length} {tasks.length === 1 ? "task" : "tasks"}
                </span>
              </div>

              {/* Right Date Ruler Columns */}
              <div
                className="col-span-8 lg:col-span-8 grid divide-x divide-slate-200/80 relative"
                style={{
                  gridTemplateColumns: `repeat(${intervals.length}, minmax(0, 1fr))`,
                }}
              >
                {intervals.map((interval) => (
                  <div
                    key={interval.id}
                    className={`py-2.5 px-1 text-center transition-colors ${
                      interval.isToday
                        ? "bg-primary-light/70"
                        : interval.isWeekend
                          ? "bg-slate-50/50"
                          : ""
                    }`}
                  >
                    <p
                      className={`text-[10px] font-bold uppercase tracking-tight ${
                        interval.isToday ? "text-primary" : "text-slate-400"
                      }`}
                    >
                      {interval.label}
                    </p>
                    {viewMode === "Day" ? (
                      <div
                        className={`mt-0.5 inline-flex w-6.5 h-6.5 items-center justify-center rounded-full text-xs font-bold transition-all ${
                          interval.isToday
                            ? "bg-primary text-white shadow-xs"
                            : "text-slate-700"
                        }`}
                      >
                        {interval.subLabel}
                      </div>
                    ) : (
                      <div
                        className={`mt-0.5 inline-flex items-center justify-center px-2 py-0.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                          interval.isToday
                            ? "bg-primary text-white shadow-xs"
                            : "text-slate-700"
                        }`}
                      >
                        {interval.subLabel}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Jira-Style Timeline Hierarchy: Collapsible Project Epic Header + 1 Row Per Task */}
            <div className="divide-y divide-slate-200/70">
              {tracks.map((track) => {
                const isCollapsed = Boolean(collapsedTracks[track.id]);
                const trackTasks = track.tasks || [];

                return (
                  <div key={track.id} className="bg-white">
                    {/* Project / Epic Summary Row */}
                    <div className="grid grid-cols-12 bg-slate-50/75 hover:bg-slate-100/70 transition-colors">
                      {/* Left: Collapsible Project Header */}
                      <div className="col-span-4 lg:col-span-4 h-11 px-3 flex items-center justify-between border-r border-slate-200/80 bg-slate-50/95 sticky left-0 z-10 shadow-[1px_0_4px_rgba(0,0,0,0.03)]">
                        <button
                          type="button"
                          onClick={() => toggleTrackCollapse(track.id)}
                          className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer group"
                          title={isCollapsed ? "Expand project tasks" : "Collapse project tasks"}
                        >
                          <span className="p-0.5 text-slate-400 group-hover:text-slate-700 rounded transition-colors shrink-0">
                            {isCollapsed ? (
                              <ChevronRight size={14} />
                            ) : (
                              <ChevronDown size={14} />
                            )}
                          </span>
                          <span
                            className="w-2.5 h-2.5 rounded-xs shrink-0"
                            style={{ backgroundColor: track.themeColor }}
                          />
                          {track.key && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white border border-slate-200/90 text-slate-600 shrink-0">
                              {track.key}
                            </span>
                          )}
                          <h4
                            className="font-bold text-xs text-slate-900 truncate"
                            title={track.title}
                          >
                            {track.title}
                          </h4>
                        </button>

                        <span className="text-[10px] font-semibold text-slate-500 bg-white border border-slate-200/80 px-2 py-0.5 rounded-full shrink-0 ml-2 tabular-nums">
                          {track.completedCount}/{track.taskCount}
                        </span>
                      </div>

                      {/* Right: Project Timeline Grid Header Strip */}
                      <div className="col-span-8 lg:col-span-8 h-11 relative">
                        <div
                          className="absolute inset-0 grid divide-x divide-slate-100/90 pointer-events-none"
                          style={{
                            gridTemplateColumns: `repeat(${intervals.length}, minmax(0, 1fr))`,
                          }}
                        >
                          {intervals.map((interval) => (
                            <div
                              key={interval.id}
                              className={`h-full border-r border-dashed border-slate-200/60 ${
                                interval.isToday
                                  ? "bg-primary-light/25"
                                  : interval.isWeekend
                                    ? "bg-slate-100/40"
                                    : ""
                              }`}
                            />
                          ))}
                        </div>

                        {todayPositionPercent !== null && (
                          <div
                            className="absolute inset-y-0 w-0.5 bg-primary z-5 pointer-events-none"
                            style={{ left: `${todayPositionPercent}%` }}
                          />
                        )}

                        {isCollapsed && (
                          <div className="relative z-10 flex items-center px-4 h-full text-[11px] text-slate-400 italic">
                            {track.taskCount} {track.taskCount === 1 ? "task" : "tasks"} collapsed
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Expanded Child Task Rows (1 Row = 1 Task, aligned left & right) */}
                    {!isCollapsed && trackTasks.length > 0 && (
                      <div className="divide-y divide-slate-100">
                        {trackTasks.map((task) => {
                          const tId = task.id || task._id;
                          const st = (task.status || "").toUpperCase();
                          const isCompleted = st === "COMPLETED" || st === "DONE";
                          const isInProgress =
                            st === "IN_PROGRESS" || st === "IN_REVIEW" || st === "REVIEW";
                          const primaryAssignee =
                            Array.isArray(task.assignees) && task.assignees.length > 0
                              ? task.assignees[0]
                              : task.creator || null;

                          return (
                            <div
                              key={tId}
                              className="grid grid-cols-12 hover:bg-slate-50/70 transition-colors group"
                            >
                              {/* Left: Task Item Cell */}
                              <button
                                type="button"
                                onClick={() => onTaskClick?.(task)}
                                className="col-span-4 lg:col-span-4 h-11 pl-9 pr-3 flex items-center justify-between gap-2 border-r border-slate-200/80 bg-white group-hover:bg-slate-50/95 sticky left-0 z-10 shadow-[1px_0_4px_rgba(0,0,0,0.02)] text-left cursor-pointer"
                              >
                                <div className="flex items-center gap-2 min-w-0 flex-1">
                                  {isCompleted ? (
                                    <CheckCircle2
                                      size={14}
                                      className="text-emerald-500 shrink-0"
                                    />
                                  ) : isInProgress ? (
                                    <Clock
                                      size={14}
                                      className="text-primary shrink-0"
                                    />
                                  ) : (
                                    <Circle
                                      size={14}
                                      className="text-slate-300 shrink-0"
                                    />
                                  )}
                                  <span
                                    className={`text-xs font-medium truncate ${
                                      isCompleted
                                        ? "text-slate-400 line-through"
                                        : "text-slate-800 group-hover:text-primary"
                                    }`}
                                    title={task.title}
                                  >
                                    {task.title}
                                  </span>
                                </div>

                                {primaryAssignee && (
                                  <Avatar
                                    src={primaryAssignee.avatar}
                                    name={primaryAssignee.name}
                                    email={primaryAssignee.email}
                                    size="xxs"
                                    className="w-5 h-5 shrink-0 ring-1 ring-slate-200"
                                  />
                                )}
                              </button>

                              {/* Right: Synchronized Task Bar Row */}
                              <div className="col-span-8 lg:col-span-8 h-11 relative">
                                <div
                                  className="absolute inset-0 grid divide-x divide-slate-100/90 pointer-events-none z-0"
                                  style={{
                                    gridTemplateColumns: `repeat(${intervals.length}, minmax(0, 1fr))`,
                                  }}
                                >
                                  {intervals.map((interval) => (
                                    <div
                                      key={interval.id}
                                      className={`h-full border-r border-dashed border-slate-200/60 ${
                                        interval.isToday
                                          ? "bg-primary-light/25"
                                          : interval.isWeekend
                                            ? "bg-slate-50/40"
                                            : ""
                                      }`}
                                    />
                                  ))}
                                </div>

                                {todayPositionPercent !== null && (
                                  <div
                                    className="absolute inset-y-0 w-0.5 bg-primary z-5 pointer-events-none"
                                    style={{ left: `${todayPositionPercent}%` }}
                                  />
                                )}

                                {task.isVisible ? (
                                  <div className="relative z-10 w-full h-full px-1">
                                    <TimelineTaskBar
                                      task={task}
                                      colorTokens={track.colorTokens}
                                      projectName={track.title}
                                      onClick={onTaskClick}
                                      onHoverStart={handleHoverStart}
                                      onHoverEnd={handleHoverEnd}
                                    />
                                  </div>
                                ) : (
                                  <div className="relative z-10 flex items-center h-full px-3">
                                    <button
                                      type="button"
                                      onClick={() => onTaskClick?.(task)}
                                      className="text-[11px] font-medium text-slate-400 hover:text-primary bg-slate-100/80 hover:bg-primary-light/50 px-2.5 py-0.5 rounded-full transition-colors cursor-pointer"
                                    >
                                      {task.isOutOfViewBefore
                                        ? "← Earlier than range"
                                        : "Later than range →"}
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {!isCollapsed && trackTasks.length === 0 && (
                      <div className="grid grid-cols-12">
                        <div className="col-span-4 lg:col-span-4 h-10 pl-9 pr-3 flex items-center border-r border-slate-200/80 text-[11px] text-slate-400 italic sticky left-0 bg-white">
                          No tasks in this project
                        </div>
                        <div className="col-span-8 lg:col-span-8 h-10" />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        /* Empty State */
        <div className="p-14 text-center bg-slate-50/40 rounded-2xl border border-dashed border-slate-200 m-4">
          <div className="w-12 h-12 rounded-xl bg-primary-light border border-primary-subtle text-primary flex items-center justify-center mx-auto mb-3 shadow-xs">
            <Calendar size={24} />
          </div>
          <h3 className="text-base font-bold text-slate-800">
            No Timeline Milestones Found
          </h3>
          <p className="text-xs text-slate-400 mt-1.5 max-w-md mx-auto leading-relaxed">
            There are no tasks matching your active filters or date window.
            Create new tasks with start and due dates to track live Gantt
            sprints here.
          </p>
          {onAddTask && (
            <Button
              variant="primary"
              size="md"
              leftIcon={Plus}
              onClick={onAddTask}
              className="mt-4"
            >
              Create Task
            </Button>
          )}
        </div>
      )}

      {/* Floating Task Overview Hover Card */}
      {hoveredData && (
        <TimelineTaskHoverCard
          task={hoveredData.task}
          colorTokens={hoveredData.colorTokens}
          projectName={hoveredData.projectName}
          anchorRect={hoveredData.anchorRect}
          onOpenDetails={onTaskClick}
          onMouseEnter={handleHoverCardEnter}
          onMouseLeave={handleHoverCardLeave}
        />
      )}
    </Card>
  );
};

export default TimelineCalendarGrid;
