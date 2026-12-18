import React, { useState, useCallback } from "react";
import { Plus, RefreshCw } from "lucide-react";
import { PageHeader } from "../../shared/components/layout/PageHeader.jsx";
import { Button } from "../../shared/components/ui/Button.jsx";
import { InlineAlert } from "../../shared/components/ui/InlineAlert.jsx";
import { Modal } from "../../shared/components/ui/Modal.jsx";
import { Pagination } from "../../shared/components/ui/Pagination.jsx";
import { ViewToggle } from "../../shared/components/ui/ViewToggle.jsx";
import { TaskList } from "../../features/tasks/components/TaskList.jsx";
import { TaskFilter } from "../../features/tasks/components/TaskFilter.jsx";
import { CreateTaskModal } from "../../features/tasks/components/CreateTaskModal.jsx";
import { TaskDetails } from "../../features/tasks/components/TaskDetails.jsx";
import { useTasks } from "../../features/tasks/hooks/useTasks.js";
import { taskService } from "../../features/tasks/services/task.service.js";
import { usePaginatedQuery } from "../../shared/hooks/usePaginatedQuery.js";

const PAGE_SIZE = 9;
const TASKS_VIEW_STORAGE_KEY = "zyra_tasks_view_mode";

const readStoredTaskView = () => {
  try {
    const saved = localStorage.getItem(TASKS_VIEW_STORAGE_KEY);
    return saved === "list" ? "list" : "grid";
  } catch {
    return "grid";
  }
};

/**
 * Presentation Layer: TasksPage
 * Layer: pages/tasks/
 * Responsibility: Task overview with status filtering, Grid/List ViewToggle, server-side pagination, modal creation and detail inspection.
 */
export const TasksPage = () => {
  const { filter, setFilter, addTask } = useTasks({ autoFetch: false });
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState(null);
  const [viewMode, setViewMode] = useState(readStoredTaskView);

  const fetchTasksPage = useCallback(
    async ({ page, limit }, { signal }) => {
      const params = {
        scope: "mine",
        page,
        limit,
        ...(filter === "INDIVIDUAL"
          ? { isIndividual: "true" }
          : filter === "OVERDUE"
            ? { overdue: "true" }
            : filter && filter !== "ALL"
              ? { status: filter }
              : {}),
      };
      const res = await taskService.getTasks(params, { signal });
      const items = res?.tasks || res?.data || [];
      return {
        items,
        total: res?.pagination?.total ?? items.length,
        totalPages: res?.pagination?.totalPages ?? 1,
      };
    },
    [filter],
  );

  const {
    items: paginatedTasks,
    page,
    totalPages,
    loading,
    error,
    setPage,
    refetch,
  } = usePaginatedQuery({
    fetcher: fetchTasksPage,
    queryKey: `tasks:${filter}`,
    limit: PAGE_SIZE,
  });

  const handleViewModeChange = (nextMode) => {
    const normalized = nextMode === "list" ? "list" : "grid";
    setViewMode(normalized);
    try {
      localStorage.setItem(TASKS_VIEW_STORAGE_KEY, normalized);
    } catch {
      // Ignore storage quota errors
    }
  };

  const handlePageChange = (nextPage) => {
    setPage(nextPage);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleCreate = async (data) => {
    try {
      await addTask(data);
      setIsCreateOpen(false);
      refetch(1);
    } catch (err) {
      console.error("Failed to add task:", err);
    }
  };

  return (
    <div className="space-y-6 pb-16">
      <PageHeader
        title="Tasks"
        subtitle="Manage and organize your team's workflow."
        action={
          <Button
            type="button"
            variant="primary"
            size="md"
            leftIcon={Plus}
            onClick={() => setIsCreateOpen(true)}
          >
            Create Task
          </Button>
        }
      />

      {/* Toolbar: Segmented Filter Tabs + Grid/List ViewToggle */}
      <div className="flex items-center justify-between gap-2 md:gap-3 min-w-0">
        <div className="flex-1 min-w-0">
          <TaskFilter currentFilter={filter} onFilterChange={setFilter} />
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <ViewToggle
            value={viewMode}
            onChange={handleViewModeChange}
            ariaLabel="Tasks view mode"
          />
        </div>
      </div>

      {error && (
        <InlineAlert
          variant="error"
          message={error}
          action={
            <Button
              type="button"
              variant="secondary"
              size="sm"
              leftIcon={RefreshCw}
              onClick={() => refetch()}
            >
              Try Again
            </Button>
          }
        />
      )}

      <TaskList
        tasks={paginatedTasks}
        viewMode={viewMode}
        loading={loading}
        onTaskClick={(task) => setSelectedTask(task)}
      />

      {totalPages > 1 && (
        <Pagination
          currentPage={page}
          totalPages={totalPages}
          onPageChange={handlePageChange}
          className="mt-2"
        />
      )}

      {/* Modern Create Task Modal */}
      <CreateTaskModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onSubmit={handleCreate}
      />

      {/* Task Details Modal */}
      <Modal
        isOpen={!!selectedTask}
        onClose={() => setSelectedTask(null)}
        title="Task Overview"
        maxWidth="max-w-2xl"
      >
        <TaskDetails
          task={selectedTask}
          taskId={selectedTask?.id || selectedTask?._id}
          onUpdate={(updated) => {
            setSelectedTask(updated);
            refetch();
          }}
          onDelete={() => {
            setSelectedTask(null);
            refetch();
          }}
          onClose={() => setSelectedTask(null)}
        />
      </Modal>
    </div>
  );
};

export default TasksPage;
