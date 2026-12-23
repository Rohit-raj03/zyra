import React from "react";
import { FolderKanban } from "lucide-react";
import { ProjectCard } from "./ProjectCard.jsx";
import { EmptyState } from "../../../shared/components/ui/EmptyState.jsx";

/**
 * Feature Component: ProjectList
 * Layer: features/projects/components/
 * Responsibility: Renders grid of project cards with empty state when no projects match.
 */
export const ProjectList = ({
  projects = [],
  loading = false,
  onProjectClick,
  onCreateClick,
}) => {
  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 md:gap-4 sm:gap-5">
        {Array.from({ length: 9 }).map((_, idx) => (
          <div
            key={idx}
            className="p-5 bg-surface-card rounded-xl border border-border-default shadow-(--shadow-card) animate-pulse space-y-4"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-surface-subtle shrink-0" />
              <div className="space-y-2 flex-1">
                <div className="h-2.5 w-24 rounded bg-surface-subtle" />
                <div className="h-4 w-32 rounded bg-surface-subtle" />
              </div>
            </div>
            <div className="space-y-2">
              <div className="h-4 w-3/4 rounded bg-surface-subtle" />
              <div className="h-3 w-full rounded bg-surface-subtle" />
            </div>
            <div className="space-y-2 pt-2">
              <div className="h-3 w-full rounded bg-surface-subtle" />
              <div className="h-1.5 w-full rounded-full bg-surface-subtle" />
            </div>
            <div className="pt-3.5 border-t border-border-subtle flex items-center justify-between">
              <div className="h-6 w-20 rounded-full bg-surface-subtle" />
              <div className="h-3 w-20 rounded bg-surface-subtle" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (projects.length === 0) {
    return (
      <EmptyState
        icon={FolderKanban}
        title="No projects found"
        description="Try adjusting your search criteria or create your first team project to get started."
        actionText={onCreateClick ? "Create New Project" : undefined}
        onAction={onCreateClick}
      />
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
      {projects.map((p) => (
        <ProjectCard key={p.id || p._id} project={p} onClick={onProjectClick} />
      ))}
    </div>
  );
};

export default ProjectList;
