import React from "react";
import { useNavigate } from "react-router-dom";
import {
  FolderKanban,
  Calendar,
  ChevronRight,
} from "lucide-react";
import { Badge } from "../../../shared/components/ui/Badge.jsx";
import { Avatar } from "../../../shared/components/ui/Avatar.jsx";
import { ROUTES } from "../../../shared/constants/routes.js";
import { formatDate } from "../../../shared/utils/formatDate.js";

const STATUS_VARIANTS = {
  ACTIVE: "success",
  IN_PROGRESS: "primary",
  PLANNING: "warning",
  ON_HOLD: "warning",
  COMPLETED: "default",
  ARCHIVED: "default",
};

const PRIORITY_VARIANTS = {
  LOW: "default",
  MEDIUM: "warning",
  HIGH: "danger",
  URGENT: "danger",
};

/**
 * Feature Component: ProjectCard
 * Layer: features/projects/components/
 * Responsibility: Displays single project card with status, category, tagged member avatars, linked task metrics, and progress indicator.
 */
export const ProjectCard = ({ project, onClick }) => {
  const navigate = useNavigate();

  const handleClick = () => {
    if (onClick) {
      onClick(project);
    } else {
      navigate(ROUTES.PROJECT_DETAILS(project.id || project._id));
    }
  };

  const members = project.members || [];
  const progress = project.progress || 0;
  const accentColor =
    project.color && project.color.toUpperCase() !== "#4361EE"
      ? project.color
      : "#3f96fd";

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={handleClick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleClick();
        }
      }}
      className="p-5 bg-surface-card rounded-xl border border-border-default shadow-(--shadow-card) hover:border-primary/40 hover:shadow-(--shadow-card-hover) transition-all duration-150 ease-out cursor-pointer group flex flex-col justify-between focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
    >
      <div>
        {/* Header badges & icon */}
        <div className="flex items-start justify-between gap-2 mb-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center text-white shadow-xs shrink-0 transition-transform duration-150 ease-out group-hover:scale-105"
              style={{ backgroundColor: accentColor }}
            >
              <FolderKanban size={19} />
            </div>
            <div className="min-w-0">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 truncate">
                {project.category || "General Project"}
              </span>
              <div className="flex items-center flex-wrap gap-1.5 mt-1">
                <Badge variant={STATUS_VARIANTS[project.status] || "default"}>
                  {project.status?.replace("_", " ")}
                </Badge>
                {project.priority && (
                  <Badge
                    variant={PRIORITY_VARIANTS[project.priority] || "default"}
                  >
                    {project.priority}
                  </Badge>
                )}
              </div>
            </div>
          </div>

          <ChevronRight
            size={18}
            className="text-slate-300 group-hover:text-primary group-hover:translate-x-0.5 transition-all shrink-0 mt-1"
          />
        </div>

        {/* Title & Description */}
        <h3 className="text-base font-bold text-slate-900 group-hover:text-primary transition-colors line-clamp-1">
          {project.name}
        </h3>
        <p className="text-xs text-slate-500 mt-1.5 line-clamp-2 leading-relaxed">
          {project.description || "No description provided for this project."}
        </p>

        {/* Progress Bar & Connected Task Metric */}
        <div className="mt-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-500">
              Connected Tasks
            </span>
            <span className="font-bold text-slate-700 tabular-nums">
              {project.completedTasksCount || 0}/{project.tasksCount || 0}{" "}
              <span className="text-primary">({progress}%)</span>
            </span>
          </div>
          <div className="w-full bg-surface-subtle rounded-full h-1.5 overflow-hidden">
            <div
              className="h-1.5 rounded-full transition-all duration-300"
              style={{
                width: `${progress}%`,
                backgroundColor: accentColor,
              }}
            />
          </div>
        </div>
      </div>

      {/* Footer: Tagged Members & Due Date */}
      <div className="mt-5 pt-3.5 border-t border-border-subtle flex items-center justify-between text-xs">
        {/* Tagged Members Avatar Stack */}
        <div className="flex items-center gap-2">
          {members.length > 0 ? (
            <div className="flex items-center -space-x-1.5">
              {members.slice(0, 4).map((m, index) => {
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
                  `pm-${index}`;

                return (
                  <Avatar
                    key={key}
                    src={avatar}
                    name={name}
                    email={email}
                    size="xs"
                    className="ring-2 ring-white"
                  />
                );
              })}
              {members.length > 4 && (
                <span className="flex items-center justify-center w-6 h-6 rounded-full bg-slate-100 text-[10px] font-bold text-slate-600 ring-2 ring-white shrink-0">
                  +{members.length - 4}
                </span>
              )}
            </div>
          ) : (
            <span className="text-[11px] text-slate-400 italic">
              No members tagged
            </span>
          )}
        </div>

        {/* Target Deadline */}
        <div className="flex items-center gap-1.5 text-slate-400 text-xs">
          <Calendar size={13} />
          <span>
            {project.dueDate ? formatDate(project.dueDate) : "No due date"}
          </span>
        </div>
      </div>
    </div>
  );
};
