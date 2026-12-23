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
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 md:gap-4">
        <div className="group p-3.5 sm:p-4 bg-surface-card rounded-xl border border-border-default shadow-(--shadow-card) flex flex-col justify-between gap-2.5 transition-all duration-150 ease-out hover:border-border-highlight min-w-0">
          <div className="flex items-center justify-between gap-3 w-full">
            <span className="text-xs font-semibold text-slate-500 truncate">
              Total Initiatives
            </span>
            <span className="t-icon-badge text-primary group-hover:border-primary/35 h-9 w-9 rounded-xl flex items-center justify-center shrink-0 transition-all duration-150 ease-out group-hover:scale-105 group-hover:shadow-sm">
              <FolderKanban size={17} strokeWidth={1.9} />
            </span>
          </div>
          <p className="text-2xl font-bold text-slate-900 tabular-nums tracking-tight leading-none truncate">
            {String(totalProjects).padStart(2, "0")}
          </p>
        </div>

        <div className="group p-3.5 sm:p-4 bg-surface-card rounded-xl border border-border-default shadow-(--shadow-card) flex flex-col justify-between gap-2.5 transition-all duration-150 ease-out hover:border-border-highlight min-w-0">
          <div className="flex items-center justify-between gap-3 w-full">
            <span className="text-xs font-semibold text-slate-500 truncate">
              Active Workspaces
            </span>
            <span className="t-icon-badge text-emerald-600 border-emerald-200/70 bg-emerald-50/90 group-hover:border-emerald-300 h-9 w-9 rounded-xl flex items-center justify-center shrink-0 transition-all duration-150 ease-out group-hover:scale-105 group-hover:shadow-sm">
              <CheckCircle2 size={17} strokeWidth={1.9} />
            </span>
          </div>
          <p className="text-2xl font-bold text-slate-900 tabular-nums tracking-tight leading-none truncate">
            {String(activeProjects).padStart(2, "0")}
          </p>
        </div>

        <div className="group p-3.5 sm:p-4 bg-surface-card rounded-xl border border-border-default shadow-(--shadow-card) flex flex-col justify-between gap-2.5 transition-all duration-150 ease-out hover:border-border-highlight min-w-0">
          <div className="flex items-center justify-between gap-3 w-full">
            <span className="text-xs font-semibold text-slate-500 truncate">
              Connected Tasks
            </span>
            <span className="t-icon-badge text-primary group-hover:border-primary/35 h-9 w-9 rounded-xl flex items-center justify-center shrink-0 transition-all duration-150 ease-out group-hover:scale-105 group-hover:shadow-sm">
              <Layers size={17} strokeWidth={1.9} />
            </span>
          </div>
          <p className="text-2xl font-bold text-slate-900 tabular-nums tracking-tight leading-none truncate">
            {String(totalTasks).padStart(2, "0")}
          </p>
        </div>

        <div className="group p-3.5 sm:p-4 bg-surface-card rounded-xl border border-border-default shadow-(--shadow-card) flex flex-col justify-between gap-2.5 transition-all duration-150 ease-out hover:border-border-highlight min-w-0">
          <div className="flex items-center justify-between gap-3 w-full">
            <span className="text-xs font-semibold text-slate-500 truncate">
              Tagged Contributors
            </span>
            <span className="t-icon-badge text-amber-600 border-amber-200/70 bg-amber-50/90 group-hover:border-amber-300 h-9 w-9 rounded-xl flex items-center justify-center shrink-0 transition-all duration-150 ease-out group-hover:scale-105 group-hover:shadow-sm">
              <Users size={17} strokeWidth={1.9} />
            </span>
          </div>
          <p className="text-2xl font-bold text-slate-900 tabular-nums tracking-tight leading-none truncate">
            {String(totalMembers).padStart(2, "0")}
          </p>
        </div>
      </div>

      {/* 3. Search and Status Filter Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 min-w-0">
        {/* Search Input */}
        <div className="relative flex-1 max-w-md min-w-0">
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
        <div className="w-full lg:w-auto min-w-0 pb-1.5 md:pb-0">
          <SegmentedTabs
            tabs={PROJECT_FILTER_TABS}
            activeTab={filter}
            onChange={setFilter}
            ariaLabel="Filter projects by status"
            scrollable
            className="md:w-fit"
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
