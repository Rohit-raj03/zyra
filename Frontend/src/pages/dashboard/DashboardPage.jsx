import React, {
  useState,
  useMemo,
  useRef,
  useCallback,
  useEffect,
} from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { RefreshCw } from "lucide-react";
import { StatsOverviewCards } from "../../features/dashboard/components/StatsOverviewCards.jsx";
import { CompletionVelocityChart } from "../../features/dashboard/components/CompletionVelocityChart.jsx";
import { AssignedTasksList } from "../../features/dashboard/components/AssignedTasksList.jsx";
import { ScheduleRightRail } from "../../features/dashboard/components/ScheduleRightRail.jsx";
import { DashboardWeatherClock } from "../../features/dashboard/components/DashboardWeatherClock.jsx";
import { Button } from "../../shared/components/ui/Button.jsx";
import { InlineAlert } from "../../shared/components/ui/InlineAlert.jsx";
import { useAuth } from "../../features/auth/hooks/useAuth.js";
import {
  usePersonalDashboard,
  hasFreshPersonalDashboardCache,
} from "../../features/dashboard/hooks/usePersonalDashboard.js";
import {
  useTasks,
  hasFreshTasksCache,
} from "../../features/tasks/hooks/useTasks.js";
import {
  useProjects,
  hasFreshProjectsCache,
} from "../../features/projects/hooks/useProjects.js";
import { useNotifications } from "../../features/notifications/hooks/useNotifications.js";
import { useDynamicGreeting } from "../../shared/hooks/useDynamicGreeting.js";
import { openTaskOverview } from "../../features/tasks/store/taskSlice.js";
import { ROUTES } from "../../shared/constants/routes.js";
import {
  computeProjectMetrics,
  computeTaskMetrics,
} from "../../features/dashboard/utils/dashboardMetrics.js";
import { orchestrateDashboardFetch } from "../../features/dashboard/utils/dashboardOrchestrator.js";

/**
 * Presentation Layer: DashboardPage
 * Layer: pages/dashboard/
 * Responsibility: Personal Employee Dashboard (/dashboard) displaying strictly
 * user-scoped projects, assigned tasks, completion velocity, schedule, and activities.
 */
export const DashboardPage = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const tasksSectionRef = useRef(null);

  const { user } = useAuth();
  const {
    dashboardData,
    loading: dashboardLoading,
    error: dashboardError,
    refreshDashboard,
  } = usePersonalDashboard({ autoFetch: false });
  const {
    allTasks = [],
    loading: tasksLoading,
    fetchTasks,
    addTask,
  } = useTasks({ autoFetch: false });
  const {
    allProjects = [],
    loading: projectsLoading,
    fetchProjects,
  } = useProjects({ autoFetch: false });
  const {
    notifications = [],
    unreadCount = 0,
    markAsRead,
    refreshNotifications,
  } = useNotifications({ autoFetch: false });
  const greeting = useDynamicGreeting();

  const [hasWarmCache] = useState(() =>
    Boolean(
      hasFreshPersonalDashboardCache() &&
      hasFreshTasksCache() &&
      hasFreshProjectsCache(),
    ),
  );
  const [initialSettled, setInitialSettled] = useState(() => hasWarmCache);

  const runDashboardLoad = useCallback(
    async ({ force = false, signal } = {}) => {
      try {
        return await orchestrateDashboardFetch({
          refreshDashboard,
          fetchTasks,
          fetchProjects,
          refreshNotifications,
          force,
          signal,
        });
      } finally {
        if (!signal?.aborted) {
          setInitialSettled(true);
        }
      }
    },
    [refreshDashboard, fetchTasks, fetchProjects, refreshNotifications],
  );

  useEffect(() => {
    const controller = new AbortController();
    runDashboardLoad({ force: false, signal: controller.signal });
    return () => {
      controller.abort();
    };
  }, [runDashboardLoad]);

  const showInitialSkeleton = !initialSettled && !hasWarmCache;

  const [activeTaskFilter, setActiveTaskFilter] = useState("ALL");
  const overviewTask = useSelector((state) => state.tasks?.overviewTask);
  const selectedTaskId =
    typeof overviewTask === "string"
      ? overviewTask
      : overviewTask?.id || overviewTask?._id || null;

  const firstName = (user?.name || user?.username || "there").split(" ")[0];

  const effectiveProjects = useMemo(() => {
    if (allProjects.length > 0 || !projectsLoading) {
      return allProjects;
    }
    return Array.isArray(dashboardData?.myProjectProgress)
      ? dashboardData.myProjectProgress
      : [];
  }, [allProjects, projectsLoading, dashboardData?.myProjectProgress]);

  const projectMetrics = useMemo(
    () => computeProjectMetrics(effectiveProjects, dashboardData?.summary),
    [effectiveProjects, dashboardData?.summary],
  );

  const taskMetrics = useMemo(
    () =>
      computeTaskMetrics({
        allTasks,
        user,
        summary: dashboardData?.summary,
        tasksLoading,
        dueTodayFallback: dashboardData?.tasksDueToday,
        overdueFallback: dashboardData?.myOverdueTasks,
      }),
    [
      allTasks,
      user,
      dashboardData?.summary,
      dashboardData?.tasksDueToday,
      dashboardData?.myOverdueTasks,
      tasksLoading,
    ],
  );

  const handleSelectFilterFromKpi = useCallback((filterId) => {
    setActiveTaskFilter(filterId);
    tasksSectionRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
    });
  }, []);

  const handleOpenTask = useCallback(
    (taskOrId) => {
      if (!taskOrId) return;
      dispatch(openTaskOverview(taskOrId));
    },
    [dispatch],
  );

  const handleCreateQuickTask = useCallback(
    async (taskPayload) => {
      const created = await addTask(taskPayload);
      await orchestrateDashboardFetch({
        refreshDashboard,
        fetchTasks,
        fetchProjects,
        refreshNotifications,
        force: true,
      });
      return created;
    },
    [
      addTask,
      refreshDashboard,
      fetchTasks,
      fetchProjects,
      refreshNotifications,
    ],
  );

  const handleRefreshDashboard = useCallback(
    () => runDashboardLoad({ force: true }),
    [runDashboardLoad],
  );

  const handleOpenTimeline = useCallback(
    () => navigate(ROUTES.TIMELINE),
    [navigate],
  );

  return (
    <div className="max-w-400 mx-auto space-y-6">
      {/* Dynamic Greeting Header */}
      <div className="bg-surface-card rounded-xl border border-border-default shadow-(--shadow-card) flex flex-col sm:flex-row justify-between">
        <div className="px-6 pt-5 pb-3 sm:py-5 flex flex-col justify-center">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight leading-tight">
            {greeting}, {firstName}
          </h1>
          {showInitialSkeleton ? (
            <div
              className="h-4 sm:h-5 w-52 rounded bg-surface-subtle animate-pulse mt-1"
              aria-label="Loading workspace summary"
            />
          ) : (
            <p className="text-xs sm:text-sm text-slate-500 mt-1 tabular-nums">
              {taskMetrics.pendingCount} pending{" "}
              {taskMetrics.pendingCount === 1 ? "task" : "tasks"} across{" "}
              {projectMetrics.totalProjects}{" "}
              {projectMetrics.totalProjects === 1 ? "project" : "projects"}
            </p>
          )}
        </div>

        <DashboardWeatherClock />
      </div>

      {/* Non-blocking API Error Alert */}
      {dashboardError && !dashboardData && (
        <InlineAlert
          variant="error"
          message={dashboardError}
          action={
            <Button
              variant="secondary"
              size="sm"
              leftIcon={RefreshCw}
              onClick={handleRefreshDashboard}
            >
              Retry
            </Button>
          }
        />
      )}

      {/* Top 4-Card KPI Strip */}
      <StatsOverviewCards
        projectMetrics={projectMetrics}
        taskMetrics={taskMetrics}
        activeTaskFilter={activeTaskFilter}
        onSelectFilter={handleSelectFilterFromKpi}
        loading={
          showInitialSkeleton ||
          (dashboardLoading && tasksLoading && projectsLoading)
        }
      />

      {/* Main Two-Column Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left / Center Workspace */}
        <div className="xl:col-span-8 space-y-6">
          <CompletionVelocityChart
            tasks={taskMetrics.myTasks}
            serverStats={dashboardData?.taskCompletionStats}
            taskDonePercent={taskMetrics.taskDonePercent}
            loading={showInitialSkeleton || (dashboardLoading && tasksLoading)}
          />

          <div ref={tasksSectionRef}>
            <AssignedTasksList
              categorized={taskMetrics.categorized}
              activeFilter={activeTaskFilter}
              selectedTaskId={selectedTaskId}
              onFilterChange={setActiveTaskFilter}
              onTaskClick={handleOpenTask}
              loading={
                showInitialSkeleton || (tasksLoading && dashboardLoading)
              }
            />
          </div>
        </div>

        {/* Right Rail */}
        <div className="xl:col-span-4">
          <ScheduleRightRail
            user={user}
            tasks={taskMetrics.myTasks}
            projects={effectiveProjects}
            dueTodayFallback={dashboardData?.tasksDueToday}
            upcomingFallback={dashboardData?.upcomingDeadlines}
            notifications={notifications}
            unreadCount={unreadCount}
            recentActivitiesFallback={dashboardData?.myRecentActivities}
            loading={showInitialSkeleton || dashboardLoading}
            onOpenTask={handleOpenTask}
            onOpenTimeline={handleOpenTimeline}
            onCreateQuickTask={handleCreateQuickTask}
            onMarkNotificationRead={markAsRead}
            onNavigate={navigate}
          />
        </div>
      </div>
    </div>
  );
};

export default DashboardPage;
