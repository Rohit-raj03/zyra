import React, { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { FolderKanban, Search, Plus, Trash2, ExternalLink } from "lucide-react";
import { Badge } from "../../../shared/components/ui/Badge.jsx";
import { ROUTES } from "../../../shared/constants/routes.js";
import { AdminConfirmationModal } from "./AdminConfirmationModal.jsx";
import { formatDate } from "../../../shared/utils/formatDate.js";
import { Avatar } from "../../../shared/components/ui/Avatar.jsx";
import { Button } from "../../../shared/components/ui/Button.jsx";

const canManageProjectOnClient = (project, user) => {
  if (!user) return true; // Preserve default admin standalone usage
  if (user.role === "admin") return true;
  const uid = (user._id || user.id)?.toString();
  if (!uid) return false;
  const managerId = (project.manager?._id || project.manager?.id || project.manager)?.toString();
  const ownerId = (project.owner?._id || project.owner?.id || project.owner)?.toString();
  return managerId === uid || ownerId === uid;
};

/**
 * Feature Component: AdminProjectManagement
 * Layer: features/admin/components/
 * Responsibility: Administrative project overview table with archive, delete, member audits, and status monitoring.
 */
export const AdminProjectManagement = ({
  projects = [],
  onDeleteProject,
  onOpenCreateProject,
  currentUser = null,
}) => {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  // Confirmation modal
  const [confirmModal, setConfirmModal] = useState({
    isOpen: false,
    title: "",
    message: "",
    confirmLabel: "",
    onConfirm: () => {},
  });

  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.category?.toLowerCase().includes(q) ||
        p.description?.toLowerCase().includes(q);

      const normalizedStatus = String(p.status || "").toUpperCase().replace(/\s+/g, "_");
      const matchesStatus =
        statusFilter === "ALL" || normalizedStatus === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [projects, searchQuery, statusFilter]);

  const promptDelete = (project) => {
    setConfirmModal({
      isOpen: true,
      title: `Delete Project: ${project.name}?`,
      message: `Are you sure you want to permanently delete this project? All associated tasks, milestones, and member allocations will be removed.`,
      confirmLabel: "Delete Project Permanently",
      onConfirm: () => onDeleteProject(project.id),
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Project Management
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Oversee organizational initiatives, deliverable health, and lead
            assignments.
          </p>
        </div>

        {onOpenCreateProject && (
          <Button
            type="button"
            variant="primary"
            size="md"
            leftIcon={Plus}
            onClick={onOpenCreateProject}
            className="self-start sm:self-auto"
          >
            Create Project
          </Button>
        )}
      </div>

      {/* Toolbar */}
      <div className="p-4 bg-white rounded-3xl border border-slate-100/90 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search
            size={15}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
          />
          <input
            type="text"
            placeholder="Search projects by name, category, or scope..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 rounded-lg border border-slate-200 text-xs bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto text-xs font-semibold">
          {["ALL", "ACTIVE", "IN_PROGRESS", "PLANNING", "ON_HOLD", "COMPLETED", "ARCHIVED"].map(
            (st) => {
              const labelMap = {
                ALL: "All",
                ACTIVE: "Active",
                IN_PROGRESS: "In Progress",
                PLANNING: "Planning",
                ON_HOLD: "On Hold",
                COMPLETED: "Completed",
                ARCHIVED: "Archived",
              };
              return (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap ${
                    statusFilter === st
                      ? "bg-primary text-white shadow-xs"
                      : "bg-slate-100 hover:bg-slate-200 text-slate-600"
                  }`}
                >
                  {labelMap[st] || st}
                </button>
              );
            },
          )}
        </div>
      </div>

      {/* Project Management Table */}
      <div className="bg-white rounded-3xl border border-slate-100/90 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <th className="py-3.5 px-4">Project Name & Category</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4">Timeline Due</th>
                <th className="py-3.5 px-4">Tagged Members</th>
                <th className="py-3.5 px-4">Task Velocity</th>
                <th className="py-3.5 px-4">Progress</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredProjects.length > 0 ? (
                filteredProjects.map((project) => {
                  const progress = project.progress || 0;
                  return (
                    <tr
                      key={project.id}
                      className="hover:bg-slate-50/60 transition-colors group"
                    >
                      {/* Name & Category */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div
                            className="w-8 h-8 rounded-xl flex items-center justify-center text-white shrink-0 font-bold"
                            style={{
                              backgroundColor: project.color || "#4361EE",
                            }}
                          >
                            <FolderKanban size={16} />
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 truncate">
                              {project.name}
                            </p>
                            <p className="text-[10px] text-slate-400">
                              {project.category || "Initiative"}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4">
                        <Badge
                          variant={
                            project.status === "ACTIVE"
                              ? "success"
                              : project.status === "IN_PROGRESS"
                                ? "primary"
                                : "default"
                          }
                        >
                          {project.status?.replace("_", " ")}
                        </Badge>
                      </td>

                      {/* Due Date */}
                      <td className="py-3.5 px-4 text-slate-500 font-medium">
                        {project.dueDate
                          ? formatDate(project.dueDate)
                          : "No due date"}
                      </td>

                      {/* Tagged Members Stack */}
                      <td className="py-3.5 px-4">
                        {project.members && project.members.length > 0 ? (
                          <div className="flex items-center">
                            <div className="flex -space-x-1.5">
                              {project.members.slice(0, 3).map((m, index) => {
                                const memberUser =
                                  m?.user && typeof m.user === "object" ? m.user : {};
                                const name = m?.name || memberUser.name || "";
                                const avatar = m?.avatar || memberUser.avatar || null;
                                const email = m?.email || memberUser.email || "";
                                const key =
                                  m?.id ||
                                  m?._id ||
                                  memberUser.id ||
                                  memberUser._id ||
                                  `apm-${index}`;

                                return (
                                  <Avatar
                                    key={key}
                                    src={avatar}
                                    name={name}
                                    email={email}
                                    size="xs"
                                    className="w-6 h-6 ring-2 ring-white"
                                  />
                                );
                              })}
                            </div>
                            <span className="ml-1 text-[11px] text-slate-500 font-medium">
                              ({project.members.length})
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400 text-[11px] italic">
                            0 members
                          </span>
                        )}
                      </td>

                      {/* Task Velocity */}
                      <td className="py-3.5 px-4 text-slate-600 font-medium">
                        {project.completedTasksCount || 0} /{" "}
                        {project.tasksCount || 0} done
                      </td>

                      {/* Progress Bar */}
                      <td className="py-3.5 px-4">
                        <div className="w-24 space-y-1">
                          <div className="flex justify-between text-[10px] font-bold text-slate-700">
                            <span>{progress}%</span>
                          </div>
                          <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                            <div
                              className="h-1.5 rounded-full transition-all"
                              style={{
                                width: `${progress}%`,
                                backgroundColor: project.color || "#4361EE",
                              }}
                            />
                          </div>
                        </div>
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              navigate(ROUTES.PROJECT_DETAILS(project.id))
                            }
                            title="Open Project Workspace"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-primary hover:bg-indigo-50 transition-colors"
                          >
                            <ExternalLink size={14} />
                          </button>

                          {canManageProjectOnClient(project, currentUser) && (
                            <button
                              type="button"
                              onClick={() => promptDelete(project)}
                              title="Delete Project"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    No projects found matching the filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Confirmation Modal */}
      <AdminConfirmationModal
        isOpen={confirmModal.isOpen}
        title={confirmModal.title}
        message={confirmModal.message}
        confirmLabel={confirmModal.confirmLabel}
        onConfirm={confirmModal.onConfirm}
        onClose={() => setConfirmModal((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
};
