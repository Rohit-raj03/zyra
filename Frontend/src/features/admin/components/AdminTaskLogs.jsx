import React, { useState, useEffect, useCallback } from "react";
import {
  Search,
  History,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Loader2,
} from "lucide-react";
import { adminService } from "../services/admin.service.js";
import { Avatar } from "../../../shared/components/ui/Avatar.jsx";
import { formatDateTime } from "../../../shared/utils/formatDate.js";

const ACTION_OPTIONS = [
  { id: "ALL", label: "All Actions" },
  { id: "TASK_CREATED", label: "Created" },
  { id: "TASK_STATUS_CHANGED", label: "Status Changed" },
  { id: "TASK_PRIORITY_CHANGED", label: "Priority Changed" },
  { id: "TASK_ASSIGNED", label: "Assigned" },
  { id: "SUBTASK_TOGGLED", label: "Subtask Toggled" },
  { id: "TASK_UPDATED", label: "Updated" },
  { id: "TASK_DELETED", label: "Deleted" },
];

const ACTION_BADGE_MAP = {
  TASK_CREATED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  TASK_STATUS_CHANGED: "bg-indigo-50 text-indigo-700 border-indigo-200",
  TASK_PRIORITY_CHANGED: "bg-amber-50 text-amber-700 border-amber-200",
  TASK_ASSIGNED: "bg-sky-50 text-sky-700 border-sky-200",
  SUBTASK_TOGGLED: "bg-purple-50 text-purple-700 border-purple-200",
  TASK_UPDATED: "bg-slate-100 text-slate-700 border-slate-200",
  TASK_DELETED: "bg-rose-50 text-rose-700 border-rose-200",
};

/**
 * Feature Component: AdminTaskLogs
 * Layer: features/admin/components/
 * Responsibility: Read-only scoped Task Activity Logs viewer with filters & pagination.
 */
export const AdminTaskLogs = ({ projects = [] }) => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [actionFilter, setActionFilter] = useState("ALL");
  const [projectFilter, setProjectFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 1,
  });

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminService.getTaskLogs({
        search: searchQuery.trim(),
        action: actionFilter,
        projectId: projectFilter,
        page,
        limit: 10,
      });
      setLogs(Array.isArray(res?.logs) ? res.logs : []);
      if (res?.pagination) {
        setPagination(res.pagination);
      }
    } catch (err) {
      console.error("Failed to fetch task logs:", err);
      setLogs([]);
    } finally {
      setLoading(false);
    }
  }, [searchQuery, actionFilter, projectFilter, page]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <History size={17} className="text-primary" />
          <span>Task Logs</span>
        </h2>
        <p className="text-xs text-slate-400 mt-0.5">
          Read-only chronological trail of task creation, status changes, assignments, and updates in your scope.
        </p>
      </div>

      {/* Filters Toolbar */}
      <div className="p-4 bg-white rounded-3xl border border-slate-100/90 shadow-xs grid grid-cols-1 sm:grid-cols-12 gap-3">
        <div className="sm:col-span-5 relative">
          <Search
            size={15}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
          />
          <input
            type="text"
            placeholder="Search by task, project, user, or change details..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            className="w-full pl-9 pr-4 py-2 rounded-lg border border-slate-200 text-xs bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        <div className="sm:col-span-4">
          <select
            aria-label="Filter task logs by project"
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
            aria-label="Filter task logs by action"
            value={actionFilter}
            onChange={(e) => {
              setActionFilter(e.target.value);
              setPage(1);
            }}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white text-slate-700 font-medium focus:ring-2 focus:ring-primary"
          >
            {ACTION_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Read-Only Task Logs Table */}
      <div className="bg-white rounded-3xl border border-slate-100/90 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <th className="py-3.5 px-4">Task &amp; Project</th>
                <th className="py-3.5 px-4">Action</th>
                <th className="py-3.5 px-4">Status Transition</th>
                <th className="py-3.5 px-4">Updated By</th>
                <th className="py-3.5 px-4">Details</th>
                <th className="py-3.5 px-4 text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    <div className="inline-flex items-center gap-2">
                      <Loader2 size={15} className="animate-spin text-primary" />
                      <span>Loading task activity logs...</span>
                    </div>
                  </td>
                </tr>
              ) : logs.length > 0 ? (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3.5 px-4">
                      <p className="font-bold text-slate-900 line-clamp-1">
                        {log.taskTitle}
                      </p>
                      <span className="text-[10px] font-semibold text-slate-400">
                        {log.projectName || "Individual Task"}
                      </span>
                    </td>

                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-block text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                          ACTION_BADGE_MAP[log.action] ||
                          "bg-slate-100 text-slate-700 border-slate-200"
                        }`}
                      >
                        {log.action?.replace(/_/g, " ")}
                      </span>
                    </td>

                    <td className="py-3.5 px-4">
                      {log.previousStatus || log.newStatus ? (
                        <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                          {log.previousStatus && (
                            <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-600">
                              {log.previousStatus}
                            </span>
                          )}
                          {log.previousStatus && log.newStatus && (
                            <ArrowRight size={12} className="text-slate-400" />
                          )}
                          {log.newStatus && (
                            <span className="px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-700">
                              {log.newStatus}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <Avatar
                          src={log.updatedBy?.avatar}
                          name={log.updatedBy?.name || "Team Member"}
                          size="xs"
                        />
                        <span className="font-semibold text-slate-700 truncate max-w-[130px]">
                          {log.updatedBy?.name || "Team Member"}
                        </span>
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-slate-600 max-w-xs">
                      <p className="line-clamp-2">{log.details || "—"}</p>
                    </td>

                    <td className="py-3.5 px-4 text-right text-[11px] font-medium text-slate-500 whitespace-nowrap">
                      {log.timestamp ? formatDateTime(log.timestamp) : "—"}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    No task logs found matching your filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="p-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span>
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} logs)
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

export default AdminTaskLogs;
