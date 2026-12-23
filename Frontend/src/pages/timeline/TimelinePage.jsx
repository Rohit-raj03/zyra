import React, { useState, useMemo, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { ExternalLink } from "lucide-react";
import { TimelineHeader } from "../../features/timeline/components/TimelineHeader.jsx";
import { TimelineSummaryCards } from "../../features/timeline/components/TimelineSummaryCards.jsx";
import { TimelineCalendarGrid } from "../../features/timeline/components/TimelineCalendarGrid.jsx";
import { CreateMeetingModal } from "../../features/timeline/components/CreateMeetingModal.jsx";
import { meetingService } from "../../features/timeline/services/meeting.service.js";
import { useProjects } from "../../features/projects/hooks/useProjects.js";
import { useTasks } from "../../features/tasks/hooks/useTasks.js";
import { taskService } from "../../features/tasks/services/task.service.js";
import { useAuth } from "../../features/auth/hooks/useAuth.js";
import { useSocketEvent } from "../../shared/hooks/useSocket.js";
import { SOCKET_EVENTS } from "../../shared/constants/socketEvents.js";
import { showToast } from "../../shared/utils/toast.js";
import {
  getPersonalizedDashboardTasks,
  getEntityId,
} from "../../features/tasks/utils/taskHelpers.js";
import { Modal } from "../../shared/components/ui/Modal.jsx";
import { TaskDetails } from "../../features/tasks/components/TaskDetails.jsx";
import { CreateTaskModal } from "../../features/tasks/components/CreateTaskModal.jsx";
import { ROUTES } from "../../shared/constants/routes.js";
import {
  generateTimelineRange,
  shiftAnchorDate,
  resolveTaskDates,
  toISODate,
  DEFAULT_TIMELINE_FILTERS,
} from "../../features/timeline/utils/timelineDateUtils.js";
import {
  normalizeTaskStatus,
  isTaskOverdue,
} from "../../features/timeline/utils/timelineColors.js";

/**
 * Deduplicates tasks by id/_id while preserving order.
 */
function deduplicateTasks(list = []) {
  const seen = new Set();
  const result = [];
  for (const t of list) {
    if (!t) continue;
    const id = String(t.id || t._id || "");
    if (!id || seen.has(id)) continue;
    seen.add(id);
    result.push(t);
  }
  return result;
}

/**
 * Presentation Layer: TimelinePage
 * Layer: pages/timeline/
 * Responsibility: Complete interactive Gantt roadmap orchestrator. Connects live projects,
 * tasks, and Google Meet meetings via REST & Socket.IO, coordinates date navigation,
 * multi-filter criteria, My Tasks / My Projects scope switching, and modal inspection.
 */
export const TimelinePage = () => {
  const navigate = useNavigate();
  const {
    projects = [],
    loading: projectsLoading,
    error: projectsError,
    fetchProjects,
  } = useProjects();
  const {
    allTasks = [],
    loading: tasksLoading,
    error: tasksError,
    addTask,
    fetchTasks,
  } = useTasks();

  // Navigation & Scale View State (Week matches the 14-day Gantt default)
  const [viewMode, setViewMode] = useState("Week"); // 'Day' | 'Week' | 'Month' | 'Quarter'
  const [anchorDate, setAnchorDate] = useState(() => new Date());

  // Scope & Filter State
  const { user } = useAuth();
  const [onlyMine, setOnlyMine] = useState(true);
  const [projectScopeTasks, setProjectScopeTasks] = useState(null);
  const [projectScopeLoading, setProjectScopeLoading] = useState(false);
  const [projectScopeError, setProjectScopeError] = useState("");
  const [scheduleRetryTick, setScheduleRetryTick] = useState(0);
  const [filters, setFilters] = useState(DEFAULT_TIMELINE_FILTERS);

  // Meetings State
  const [meetings, setMeetings] = useState([]);
  const [isCreateMeetingOpen, setIsCreateMeetingOpen] = useState(false);
  const [editingMeeting, setEditingMeeting] = useState(null);

  // Task Details Modal & Creation State
  const [selectedTask, setSelectedTask] = useState(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  // Auto fetch live projects, tasks, and meetings on mount
  useEffect(() => {
    fetchProjects?.().catch(() => {});
    fetchTasks?.().catch(() => {});
    meetingService
      .getMeetings()
      .then((res) => {
        const list = res?.meetings || res?.data || [];
        if (Array.isArray(list)) setMeetings(list);
      })
      .catch(() => {});
  }, [fetchProjects, fetchTasks]);

  // Real-time Socket.IO subscription for Meetings
  const handleMeetingCreated = useCallback((newMeeting) => {
    if (!newMeeting) return;
    const newId = String(newMeeting.id || newMeeting._id || "");
    setMeetings((prev) => {
      if (prev.some((m) => String(m.id || m._id) === newId)) return prev;
      return [...prev, newMeeting];
    });
  }, []);

  const handleMeetingDeleted = useCallback((meetingId) => {
    const targetId = String(meetingId || "");
    setMeetings((prev) =>
      prev.filter((m) => String(m.id || m._id) !== targetId)
    );
  }, []);

  const handleMeetingUpdated = useCallback((updatedMeeting) => {
    const targetId = String(updatedMeeting?.id || updatedMeeting?._id || "");
    if (!targetId) return;
    setMeetings((prev) =>
      prev.map((m) => (String(m.id || m._id) === targetId ? updatedMeeting : m))
    );
  }, []);

  useSocketEvent(SOCKET_EVENTS.MEETING_CREATED, handleMeetingCreated);
  useSocketEvent(SOCKET_EVENTS.MEETING_UPDATED, handleMeetingUpdated);
  useSocketEvent(SOCKET_EVENTS.MEETING_DELETED, handleMeetingDeleted);

  // Fetch full project-scoped tasks when switching to "My Projects" tab
  useEffect(() => {
    if (onlyMine || projectScopeTasks !== null) return undefined;
    let cancelled = false;
    setProjectScopeLoading(true);
    setProjectScopeError("");
    taskService
      .getTasks({ scope: "projects" })
      .then((res) => {
        if (!cancelled) {
          setProjectScopeTasks(res?.tasks || res?.data || []);
          setProjectScopeError("");
        }
      })
      .catch((err) => {
        if (!cancelled) {
          // Keep projectScopeTasks as null so Retry or re-entering tab fetches again
          setProjectScopeError(
            err?.message || "Failed to load project tasks. Please retry."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setProjectScopeLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [onlyMine, projectScopeTasks, scheduleRetryTick]);

  const userTimezone = user?.timezone || "";

  const { rangeTitle } = useMemo(
    () => generateTimelineRange(anchorDate, viewMode, userTimezone),
    [anchorDate, viewMode, userTimezone]
  );

  const handlePrev = useCallback(() => {
    setAnchorDate((prev) => shiftAnchorDate(prev, viewMode, -1));
  }, [viewMode]);

  const handleNext = useCallback(() => {
    setAnchorDate((prev) => shiftAnchorDate(prev, viewMode, 1));
  }, [viewMode]);

  const handleToday = useCallback(() => {
    setAnchorDate(new Date());
  }, []);

  const handleJumpToDate = useCallback((dateVal) => {
    if (!dateVal) return;
    const d = new Date(dateVal);
    if (!Number.isNaN(d.getTime())) {
      setAnchorDate(d);
    }
  }, []);

  const handleFilterChange = useCallback((key, value) => {
    setFilters((prev) => ({
      ...prev,
      [key]: value,
    }));
  }, []);

  const handleApplyFilters = useCallback((nextFilters) => {
    setFilters(nextFilters);
  }, []);

  const handleResetFilters = useCallback(() => {
    setFilters(DEFAULT_TIMELINE_FILTERS);
  }, []);

  // Strict My Tasks vs My Projects scoping + deduplication
  const scopedTasks = useMemo(() => {
    if (!onlyMine) {
      return deduplicateTasks(projectScopeTasks ?? allTasks);
    }
    return deduplicateTasks(getPersonalizedDashboardTasks(allTasks, user));
  }, [allTasks, projectScopeTasks, onlyMine, user]);

  // Unique assignees & project members for filters & meeting invitees
  const availableAssignees = useMemo(() => {
    const map = new Map();
    scopedTasks.forEach((task) => {
      if (Array.isArray(task.assignees)) {
        task.assignees.forEach((a) => {
          const id = getEntityId(a);
          const name = a?.name || a?.email;
          if (id && name && !map.has(id)) {
            map.set(id, { id, name, avatar: a?.avatar, email: a?.email });
          }
        });
      }
    });
    projects.forEach((p) => {
      if (Array.isArray(p.members)) {
        p.members.forEach((m) => {
          const u = m?.user || m;
          const id = getEntityId(u);
          const name = u?.name || u?.email;
          if (id && name && !map.has(id)) {
            map.set(id, { id, name, avatar: u?.avatar, email: u?.email });
          }
        });
      }
    });
    return Array.from(map.values()).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
  }, [scopedTasks, projects]);

  const hasActiveFilters = useMemo(() => {
    return (
      filters.project !== "ALL" ||
      filters.status !== "ALL" ||
      (Array.isArray(filters.statuses) && filters.statuses.length > 0) ||
      filters.assignee !== "ALL" ||
      filters.priority !== "ALL" ||
      Boolean(filters.startDate) ||
      Boolean(filters.dueDate) ||
      Boolean(filters.rangeStart) ||
      Boolean(filters.rangeEnd) ||
      filters.completedMode !== "ALL" ||
      Boolean(filters.overdueOnly) ||
      Boolean(filters.search?.trim())
    );
  }, [filters]);

  const filteredTasks = useMemo(() => {
    const nowMs = Date.now();

    return scopedTasks.filter((task) => {
      const tPId =
        task.projectId ||
        (typeof task.project === "string" ? task.project : null) ||
        task.project?._id ||
        task.project?.id;

      if (filters.project !== "ALL") {
        if (filters.project === "INDIVIDUAL") {
          const isInd =
            !tPId || task.isIndividual || task.projectName === "Individual Task";
          if (!isInd) return false;
        } else if (String(tPId) !== String(filters.project)) {
          return false;
        }
      }

      const normStatus = normalizeTaskStatus(task.status);
      if (Array.isArray(filters.statuses) && filters.statuses.length > 0) {
        if (!filters.statuses.includes(normStatus)) {
          return false;
        }
      } else if (filters.status !== "ALL" && normStatus !== filters.status) {
        return false;
      }

      if (filters.completedMode === "HIDE" && normStatus === "COMPLETED") {
        return false;
      }
      if (filters.completedMode === "ONLY" && normStatus !== "COMPLETED") {
        return false;
      }

      if (filters.overdueOnly && !isTaskOverdue(task, nowMs)) {
        return false;
      }

      if (filters.assignee !== "ALL") {
        const taskAssigneeIds = Array.isArray(task.assignees)
          ? task.assignees.map((a) => getEntityId(a)).filter(Boolean)
          : [];
        if (filters.assignee === "UNASSIGNED") {
          if (taskAssigneeIds.length > 0 || task.assignedTo) return false;
        } else if (!taskAssigneeIds.includes(String(filters.assignee))) {
          return false;
        }
      }

      if (filters.priority !== "ALL") {
        const normPriority = (task.priority || "").toUpperCase();
        if (normPriority !== filters.priority.toUpperCase()) {
          return false;
        }
      }

      if (filters.startDate) {
        const { startDate } = resolveTaskDates(task);
        if (toISODate(startDate) < filters.startDate) {
          return false;
        }
      }

      if (filters.dueDate) {
        if (!task.dueDate) return false;
        const { dueDate } = resolveTaskDates(task);
        if (toISODate(dueDate) > filters.dueDate) {
          return false;
        }
      }

      if (filters.rangeStart || filters.rangeEnd) {
        const { startDate, dueDate } = resolveTaskDates(task);
        const tStart = toISODate(startDate);
        const tEnd = toISODate(dueDate);
        if (filters.rangeStart && tEnd < filters.rangeStart) return false;
        if (filters.rangeEnd && tStart > filters.rangeEnd) return false;
      }

      if (filters.search && filters.search.trim()) {
        const q = filters.search.toLowerCase().trim();
        const inTitle = task.title?.toLowerCase().includes(q);
        const inDesc = task.description?.toLowerCase().includes(q);
        const inTags =
          Array.isArray(task.tags) &&
          task.tags.some((t) => t.toLowerCase().includes(q));
        const inAssignee =
          task.assignedTo?.toLowerCase().includes(q) ||
          (Array.isArray(task.assignees) &&
            task.assignees.some((a) => a.name?.toLowerCase().includes(q)));

        if (!inTitle && !inDesc && !inTags && !inAssignee) {
          return false;
        }
      }

      return true;
    });
  }, [scopedTasks, filters]);

  const handleCreateTask = async (taskData) => {
    try {
      await addTask(taskData);
      if (projectScopeTasks !== null) {
        setProjectScopeTasks(null);
      }
      setIsCreateOpen(false);
    } catch (err) {
      console.error("Failed to create task from timeline:", err);
    }
  };

  const handleCreateMeeting = async (meetingPayload) => {
    if (editingMeeting) {
      const targetId = editingMeeting.id || editingMeeting._id;
      const res = await meetingService.updateMeeting(targetId, meetingPayload);
      const updated = res?.meeting || res?.data;
      if (updated) {
        const updatedId = String(updated.id || updated._id || "");
        setMeetings((prev) =>
          prev.map((m) => (String(m.id || m._id) === updatedId ? updated : m))
        );
      }
      setEditingMeeting(null);
      showToast.success("Meeting updated successfully!");
      return;
    }

    const res = await meetingService.createMeeting(meetingPayload);
    const created = res?.meeting || res?.data;
    if (created) {
      const createdId = String(created.id || created._id || "");
      setMeetings((prev) => {
        if (prev.some((m) => String(m.id || m._id) === createdId)) return prev;
        return [...prev, created];
      });
    }
    showToast.success("Google Meet link created and added to timeline!");
  };

  const handleEditMeeting = useCallback((meeting) => {
    setEditingMeeting(meeting);
    setIsCreateMeetingOpen(true);
  }, []);

  const handleDeleteMeeting = useCallback(async (meeting) => {
    const id = meeting?.id || meeting?._id;
    if (!id) return;
    if (!window.confirm(`Delete meeting "${meeting.title}"?`)) return;
    try {
      await meetingService.deleteMeeting(id);
      setMeetings((prev) =>
        prev.filter((m) => String(m.id || m._id) !== String(id))
      );
      showToast.success("Meeting deleted.");
    } catch (err) {
      showToast.error(err, "Failed to delete meeting.");
    }
  }, []);

  const handleTaskClick = useCallback((task) => {
    setSelectedTask(task);
  }, []);

  const handleOpenFullPage = () => {
    if (selectedTask?.id || selectedTask?._id) {
      const id = selectedTask.id || selectedTask._id;
      navigate(ROUTES.TASK_DETAILS(id));
    }
  };

  const isLoading =
    ((projectsLoading || tasksLoading) && allTasks.length === 0) ||
    (!onlyMine && projectScopeLoading);
  const currentError = projectsError || tasksError || (!onlyMine ? projectScopeError : "");

  const handleRetrySchedule = useCallback(() => {
    setProjectScopeError("");
    setProjectScopeTasks(null);
    setScheduleRetryTick((n) => n + 1);
    fetchProjects?.().catch(() => {});
    fetchTasks?.().catch(() => {});
    meetingService
      .getMeetings()
      .then((res) => {
        const list = res?.meetings || res?.data || [];
        if (Array.isArray(list)) setMeetings(list);
      })
      .catch(() => {});
  }, [fetchProjects, fetchTasks]);

  return (
    <div className="space-y-4 max-w-[1600px] mx-auto pb-6">
      {/* 1. Top Header Row */}
      <TimelineHeader />

      {/* Error + Retry Banner (shows cleanly on timeout or load failure) */}
      {currentError && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
          <span className="truncate">{String(currentError)}</span>
          <button
            type="button"
            onClick={handleRetrySchedule}
            className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 transition-colors cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* 2. Dynamic 4-Column KPI Summary Row */}
      <TimelineSummaryCards tasks={filteredTasks} projects={projects} />

      {/* 3. Unified Toolbar + Split-Pane Gantt Card */}
      <TimelineCalendarGrid
        tasks={filteredTasks}
        projects={projects}
        assignees={availableAssignees}
        meetings={meetings}
        calendarSynced={true}
        onlyMine={onlyMine}
        onScopeChange={setOnlyMine}
        filters={filters}
        onApplyFilters={handleApplyFilters}
        onFilterChange={handleFilterChange}
        onResetFilters={handleResetFilters}
        loading={isLoading}
        error={currentError}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        anchorDate={anchorDate}
        onAnchorDateChange={setAnchorDate}
        rangeTitle={rangeTitle}
        onPrev={handlePrev}
        onNext={handleNext}
        onToday={handleToday}
        onOpenCreateMeeting={() => {
          setEditingMeeting(null);
          setIsCreateMeetingOpen(true);
        }}
        currentUserId={user?.id || user?._id || ""}
        currentUserRole={user?.role || ""}
        onEditMeeting={handleEditMeeting}
        onDeleteMeeting={handleDeleteMeeting}
        userTimezone={userTimezone}
        hasActiveFilters={hasActiveFilters}
        onTaskClick={handleTaskClick}
        onAddTask={() => setIsCreateOpen(true)}
        onJumpToDate={handleJumpToDate}
      />

      {/* 4. Task Details Modal */}
      <Modal
        isOpen={Boolean(selectedTask)}
        onClose={() => setSelectedTask(null)}
        title={
          <div className="flex items-center justify-between w-full pr-8">
            <span className="truncate">Task Details</span>
            {selectedTask && (
              <button
                type="button"
                onClick={handleOpenFullPage}
                className="inline-flex items-center gap-1 text-xs text-primary hover:text-primary-hover font-semibold px-2 py-1 rounded-lg hover:bg-primary-light transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
                title="Open in full dedicated page"
              >
                <span>Full Page</span>
                <ExternalLink size={12} />
              </button>
            )}
          </div>
        }
        maxWidth="max-w-3xl"
      >
        {selectedTask && (
          <TaskDetails
            task={selectedTask}
            taskId={selectedTask.id || selectedTask._id}
            onUpdate={(updated) => {
              setSelectedTask(updated);
              if (projectScopeTasks !== null) {
                setProjectScopeTasks(null);
              }
            }}
            onDelete={() => {
              setSelectedTask(null);
              if (projectScopeTasks !== null) {
                setProjectScopeTasks(null);
              }
            }}
            onClose={() => setSelectedTask(null)}
          />
        )}
      </Modal>

      {/* 5. Create Milestone / Task Modal */}
      <CreateTaskModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onSubmit={handleCreateTask}
        title="Add Milestone / Task"
        subtitle="Schedule a project milestone with start and due dates for timeline visualization."
      />

      {/* 6. Create / Edit Google Meet Link Modal */}
      <CreateMeetingModal
        isOpen={isCreateMeetingOpen}
        onClose={() => {
          setIsCreateMeetingOpen(false);
          setEditingMeeting(null);
        }}
        onSubmit={handleCreateMeeting}
        initialMeeting={editingMeeting}
        projects={projects}
        members={availableAssignees}
        defaultDate={anchorDate}
        userTimezone={userTimezone}
      />
    </div>
  );
};

export default TimelinePage;
