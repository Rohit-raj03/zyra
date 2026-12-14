import React, { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  FolderKanban,
  Plus,
  Search,
  CheckCircle2,
  Users,
  Layers,
  RefreshCw,
} from "lucide-react";
import { PageHeader } from "../../shared/components/layout/PageHeader.jsx";
import { Button } from "../../shared/components/ui/Button.jsx";
import { InlineAlert } from "../../shared/components/ui/InlineAlert.jsx";
import { Pagination } from "../../shared/components/ui/Pagination.jsx";
import { SegmentedTabs } from "../../shared/components/ui/SegmentedTabs.jsx";
import { ProjectList } from "../../features/projects/components/ProjectList.jsx";
import { CreateProjectModal } from "../../features/projects/components/CreateProjectModal.jsx";
import { useProjects } from "../../features/projects/hooks/useProjects.js";
import { projectService } from "../../features/projects/services/project.service.js";
import { usePaginatedQuery } from "../../shared/hooks/usePaginatedQuery.js";
import { ROUTES } from "../../shared/constants/routes.js";

const PAGE_SIZE = 9;

const PROJECT_FILTER_TABS = [
  { id: "ALL", label: "All Projects" },
  { id: "ACTIVE", label: "Active" },
  { id: "IN_PROGRESS", label: "In Progress" },
  { id: "PLANNING", label: "Planning" },
  { id: "ON_HOLD", label: "On Hold" },
  { id: "COMPLETED", label: "Completed" },
  { id: "ARCHIVED", label: "Archived" },
];

/**
 * Presentation Layer: ProjectsPage
 * Layer: pages/projects/
 * Responsibility: Projects hub with high-level statistics, filter/search controls, server-paginated project cards, and creation modal.
 */
export const ProjectsPage = () => {
  const navigate = useNavigate();
  const {
    allProjects,
    filter,
    search,
    setFilter,
    setSearch,
    addProject,
  } = useProjects();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [debouncedSearch, setDebouncedSearch] = useState(() => search.trim());

  useEffect(() => {
    const trimmed = search.trim();
    const timer = setTimeout(
      () => setDebouncedSearch(trimmed),
      trimmed ? 250 : 0,
    );
    return () => clearTimeout(timer);
  }, [search]);

  const fetchProjectsPage = useCallback(
    async ({ page, limit }, { signal }) => {
      const params = {
        scope: "mine",
        page,
        limit,
        ...(filter && filter !== "ALL" ? { status: filter } : {}),
        ...(debouncedSearch ? { search: debouncedSearch } : {}),
      };
      const res = await projectService.getProjects(params, { signal });
      const rawItems = res?.projects || res?.data || [];
      const items = rawItems.map((p) => {
        const pId = p.id || p._id;
        return {
          ...p,
          id: pId,
          _id: pId,
          startDate: p.startDate || p.start_date || p.createdAt,
          dueDate: p.dueDate || p.due_date || p.endDate || p.end_date,
          endDate: p.endDate || p.end_date || p.dueDate || p.due_date,
        };
      });
      return {
        items,
        total: res?.pagination?.total ?? items.length,
        totalPages: res?.pagination?.totalPages ?? 1,
      };
    },
    [filter, debouncedSearch],
  );

  const {
    items: paginatedProjects,
    page,
    totalPages,
    loading,
    error,
    setPage,
    refetch,
  } = usePaginatedQuery({
    fetcher: fetchProjectsPage,
    queryKey: `projects:${filter}:${debouncedSearch}`,
    limit: PAGE_SIZE,
  });

  const handleCreate = async (data) => {
    try {
      await addProject(data);
      setIsModalOpen(false);
      refetch(1);
    } catch {
      // Toast error handled by useProjects
    }
  };

  const handlePageChange = (nextPage) => {
    setPage(nextPage);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Metrics
  const totalProjects = allProjects.length;
  const activeProjects = allProjects.filter((p) => {
    const s = String(p.status || "").toUpperCase();
    return s === "ACTIVE" || s === "IN_PROGRESS";
  }).length;
  const totalTasks = allProjects.reduce(
    (acc, p) => acc + (p.tasksCount || 0),
    0,
  );
  const totalMembers = new Set(
    allProjects.flatMap((p) => (p.members ? p.members.map((m) => m.id) : [])),
  ).size;

  return (
    <div className="space-y-6 pb-16">
      {/* 1. Page Header */}
      <PageHeader
        title="Projects"
        subtitle="Organize initiatives, tag contributors, and connect milestone tasks."
        action={
          <Button
            type="button"
            variant="primary"
            size="md"
            leftIcon={Plus}
            onClick={() => setIsModalOpen(true)}
          >
            New Project
          </Button>
        }
      />

      {/* 2. Project Metric Overview Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="p-5 bg-surface-card rounded-xl border border-border-default shadow-(--shadow-card) space-y-1 transition-all duration-150 hover:border-border-highlight">
          <div className="w-10 h-10 rounded-xl t-icon-badge text-primary flex items-center justify-center mb-3">
            <FolderKanban size={18} strokeWidth={1.9} />
          </div>
          <p className="text-2xl font-bold text-slate-900 tabular-nums">
            {totalProjects}
          </p>
          <p className="text-xs font-medium text-slate-500">
            Total Initiatives
          </p>
        </div>

        <div className="p-5 bg-surface-card rounded-xl border border-border-default shadow-(--shadow-card) space-y-1 transition-all duration-150 hover:border-border-highlight">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200/70 text-emerald-600 flex items-center justify-center mb-3">
            <CheckCircle2 size={18} strokeWidth={1.9} />
          </div>
          <p className="text-2xl font-bold text-slate-900 tabular-nums">
            {activeProjects}
          </p>
          <p className="text-xs font-medium text-slate-500">
            Active Workspaces
          </p>
        </div>

        <div className="p-5 bg-surface-card rounded-xl border border-border-default shadow-(--shadow-card) space-y-1 transition-all duration-150 hover:border-border-highlight">
          <div className="w-10 h-10 rounded-xl t-icon-badge text-primary flex items-center justify-center mb-3">
            <Layers size={18} strokeWidth={1.9} />
          </div>
          <p className="text-2xl font-bold text-slate-900 tabular-nums">
            {totalTasks}
          </p>
          <p className="text-xs font-medium text-slate-500">Connected Tasks</p>
        </div>

        <div className="p-5 bg-surface-card rounded-xl border border-border-default shadow-(--shadow-card) space-y-1 transition-all duration-150 hover:border-border-highlight">
          <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200/70 text-amber-600 flex items-center justify-center mb-3">
            <Users size={18} strokeWidth={1.9} />
          </div>
          <p className="text-2xl font-bold text-slate-900 tabular-nums">
            {totalMembers}
          </p>
          <p className="text-xs font-medium text-slate-500">
            Tagged Contributors
          </p>
        </div>
      </div>

      {/* 3. Search and Status Filter Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Search Input */}
        <div className="relative flex-1 max-w-md">
          <Search
            size={16}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
          />
          <input
            type="text"
            placeholder="Search projects by title, key, or category..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full h-10 pl-10 pr-4 rounded-xl border border-border-default text-xs sm:text-sm bg-surface-card placeholder:text-slate-400 text-slate-800 shadow-(--shadow-card) transition-colors focus:outline-none focus:border-primary focus:ring-3 focus:ring-primary/15"
          />
        </div>

        {/* Filter Tabs */}
        <SegmentedTabs
          tabs={PROJECT_FILTER_TABS}
          activeTab={filter}
          onChange={setFilter}
          ariaLabel="Filter projects by status"
          className="w-fit"
        />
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

      {/* 4. Projects Grid */}
      <ProjectList
        projects={paginatedProjects}
        loading={loading}
        onProjectClick={(p) =>
          navigate(ROUTES.PROJECT_DETAILS(p.id || p._id))
        }
        onCreateClick={() => setIsModalOpen(true)}
      />

      {totalPages > 1 && (
        <Pagination
          currentPage={page}
          totalPages={totalPages}
          onPageChange={handlePageChange}
          className="mt-2"
        />
      )}

      {/* 5. Create Project Modal */}
      <CreateProjectModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSubmit={handleCreate}
      />
    </div>
  );
};

export default ProjectsPage;
