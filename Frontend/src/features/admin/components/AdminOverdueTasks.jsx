import React, { useState, useEffect, useCallback } from "react";
import {
  AlertCircle,
  Search,
  Eye,
  ChevronLeft,
  ChevronRight,
  Loader2,
} from "lucide-react";
import { adminService } from "../services/admin.service.js";
import { Avatar } from "../../../shared/components/ui/Avatar.jsx";
import { Badge } from "../../../shared/components/ui/Badge.jsx";
import { formatDate } from "../../../shared/utils/formatDate.js";

/**
 * Feature Component: AdminOverdueTasks
 * Layer: features/admin/components/
 * Responsibility: Dedicated paginated Overdue Tasks monitor displaying days overdue, assignee, priority, and status.
 */
export const AdminOverdueTasks = ({
  projects = [],
  onOpenTaskDetails,
  onOverdueCountChange,
}) => {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [projectFilter, setProjectFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 1,
  });

  const fetchOverdueTasks = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminService.getOverdueTasks({
        search: searchQuery.trim(),
        priority: priorityFilter,
        status: statusFilter,
        projectId: projectFilter,
        page,
        limit: 10,
      });
      setTasks(Array.isArray(res?.tasks) ? res.tasks : []);
      if (res?.pagination) {
        setPagination(res.pagination);
      }
      if (typeof res?.totalOverdue === "number") {
        onOverdueCountChange?.(res.totalOverdue);
      }
    } catch (err) {
      console.error("Failed to fetch overdue tasks:", err);
      setTasks([]);
    } finally {
      setLoading(false);
    }
  }, [
    searchQuery,
    priorityFilter,
    statusFilter,
    projectFilter,
    page,
    onOverdueCountChange,
  ]);

  useEffect(() => {
    fetchOverdueTasks();
  }, [fetchOverdueTasks]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <AlertCircle size={17} className="text-rose-600" />
            <span>Overdue Tasks</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Tasks past their scheduled due date and not yet completed across
            your permitted projects.
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-rose-50 text-rose-700 text-xs font-bold border border-rose-100 self-start sm:self-auto">
          <AlertCircle size={13} />
          <span>{pagination.total} Overdue</span>
        </span>
      </div>

      {/* Filters Toolbar */}
      <div className="p-4 bg-white rounded-3xl border border-slate-100/90 shadow-xs grid grid-cols-1 sm:grid-cols-12 gap-3">
        <div className="sm:col-span-4 relative">
          <Search
            size={15}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
          />
          <input
            type="text"
            placeholder="Search overdue task, project, or assignee..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            className="w-full pl-9 pr-4 py-2 rounded-lg border border-slate-200 text-xs bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        <div className="sm:col-span-3">
          <select
            aria-label="Filter overdue tasks by project"
            value={projectFilter}
            onChange={(e) => {
              setProjectFilter(e.target.value);
              setPage(1);
            }}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white text-slate-700 font-medium focus:ring-2 focus:ring-primary"
          >
            <option value="ALL">All Permitted Projects</option>
            {projects.map((p) => (
              <option key={p.id || p._id} value={p.id || p._id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-3">
          <select
            aria-label="Filter overdue tasks by priority"
            value={priorityFilter}
            onChange={(e) => {
              setPriorityFilter(e.target.value);
              setPage(1);
            }}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white text-slate-700 font-medium focus:ring-2 focus:ring-primary"
          >
            <option value="ALL">All Priorities</option>
            <option value="URGENT">Urgent</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>
        </div>

        <div className="sm:col-span-2">
          <select
            aria-label="Filter overdue tasks by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white text-slate-700 font-medium focus:ring-2 focus:ring-primary"
          >
            <option value="ALL">All Open Statuses</option>
            <option value="TODO">To Do</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="IN_REVIEW">In Review</option>
          </select>
        </div>
      </div>

      {/* Overdue Tasks Table */}
      <div className="bg-white rounded-3xl border border-slate-100/90 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <th className="py-3.5 px-4">Task &amp; Project</th>
                <th className="py-3.5 px-4">Assigned Employee</th>
                <th className="py-3.5 px-4">Priority</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4">Due Date</th>
                <th className="py-3.5 px-4">Days Overdue</th>
                <th className="py-3.5 px-4 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <div className="inline-flex items-center gap-2">
                      <Loader2
                        size={15}
                        className="animate-spin text-primary"
                      />
                      <span>Loading overdue tasks...</span>
                    </div>
                  </td>
                </tr>
              ) : tasks.length > 0 ? (
                tasks.map((task) => {
                  const firstAssignee =
                    Array.isArray(task.assignees) && task.assignees.length > 0
                      ? task.assignees[0]
                      : null;

                  return (
                    <tr
                      key={task.id || task._id}
                      className="hover:bg-rose-50/20 transition-colors"
                    >
                      <td className="py-3.5 px-4">
                        <p className="font-bold text-slate-900 line-clamp-1">
                          {task.title}
                        </p>
                        <span className="text-[10px] font-semibold text-slate-400">
                          {task.projectName || "Individual Task"}
                        </span>
                      </td>

                      <td className="py-3.5 px-4">
                        {firstAssignee ? (
                          <div className="flex items-center gap-2">
                            <Avatar
                              src={firstAssignee.avatar}
                              name={firstAssignee.name}
                              size="xs"
                            />
                            <span className="font-semibold text-slate-700 truncate max-w-32.5">
                              {firstAssignee.name}
                              {task.assignees.length > 1
                                ? ` +${task.assignees.length - 1}`
                                : ""}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-500">
                            {task.assignedTo || "Unassigned"}
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <Badge
                          variant={
                            task.priority === "URGENT" ||
                            task.priority === "HIGH"
                              ? "danger"
                              : "default"
                          }
                        >
                          {task.priority}
                        </Badge>
                      </td>

                      <td className="py-3.5 px-4">
                        <Badge variant="default">
                          {(task.status || "TODO").replace(/_/g, " ")}
                        </Badge>
                      </td>

                      <td className="py-3.5 px-4 font-semibold text-slate-700">
                        {task.dueDate ? formatDate(task.dueDate) : "—"}
                      </td>

                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                          {task.daysOverdue}{" "}
                          {task.daysOverdue === 1 ? "day" : "days"} overdue
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => onOpenTaskDetails?.(task)}
                          title="Inspect Task Details"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-primary hover:bg-indigo-50 transition-colors cursor-pointer"
                        >
                          <Eye size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    No overdue tasks match your current filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="p-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span>
            Page {pagination.page} of {pagination.totalPages} (
            {pagination.total} overdue tasks)
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={pagination.page <= 1}
              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:pointer-events-none"
            >
              <ChevronLeft size={14} />
            </button>
            <button
              type="button"
              onClick={() =>
                setPage((p) => Math.min(pagination.totalPages, p + 1))
              }
              disabled={pagination.page >= pagination.totalPages}
              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:pointer-events-none"
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminOverdueTasks;
