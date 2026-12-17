import React, { useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Calendar,
  Plus,
  Filter,
  Search,
  RotateCcw,
} from "lucide-react";
import { Button } from "../../../shared/components/ui/Button.jsx";
import { SegmentedTabs } from "../../../shared/components/ui/SegmentedTabs.jsx";

const SELECT_FIELD_CLASS =
  "w-full h-10 px-3.5 text-xs sm:text-sm font-medium text-slate-700 bg-slate-50 border border-slate-200/90 rounded-xl transition-colors focus:bg-white focus:border-primary focus:outline-none focus:ring-3 focus:ring-primary/15 cursor-pointer";

/**
 * Feature Component: TimelineHeader
 * Layer: features/timeline/components/
 * Responsibility: Header controls for the Timeline page including date navigation,
 * view mode switches, multi-parameter filtering (project, status, priority, search),
 * and action CTA to add milestone/task.
 */
export const TimelineHeader = ({
  rangeTitle = "Timeline",
  viewMode = "Day",
  onViewModeChange,
  onPrev,
  onNext,
  onToday,
  projects = [],
  filters = { project: "ALL", status: "ALL", priority: "ALL", search: "" },
  onFilterChange,
  onResetFilters,
  onAddTask,
}) => {
  const [showFilters, setShowFilters] = useState(false);
  const modes = ["Day", "Week", "Month", "Quarter"];

  const hasActiveFilters =
    filters.project !== "ALL" ||
    filters.status !== "ALL" ||
    filters.priority !== "ALL" ||
    Boolean(filters.search);

  return (
    <div className="space-y-4">
      {/* Top Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {/* Left: Title & Date Range Navigation */}
        <div className="flex flex-wrap items-center gap-3 sm:gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Timeline &amp; Schedule
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Project roadmap, deliverable tracks, and Gantt milestone schedule
            </p>
          </div>

          {/* Date Range Navigator */}
          <div className="inline-flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 shadow-[0_2px_10px_-2px_rgba(15,23,42,0.04)]">
            <button
              type="button"
              onClick={onPrev}
              title="Previous period"
              aria-label="Previous period"
              className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-slate-100/80 text-slate-500 hover:text-slate-900 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
            >
              <ChevronLeft size={16} />
            </button>

            <span className="text-xs font-bold text-slate-700 px-2.5 flex items-center gap-1.5 min-w-32 justify-center tabular-nums whitespace-nowrap">
              <Calendar size={13} className="text-primary shrink-0" />
              <span>{rangeTitle}</span>
            </span>

            <button
              type="button"
              onClick={onNext}
              title="Next period"
              aria-label="Next period"
              className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-slate-100/80 text-slate-500 hover:text-slate-900 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
            >
              <ChevronRight size={16} />
            </button>

            <button
              type="button"
              onClick={onToday}
              className="h-8 px-2.5 text-xs font-semibold text-primary hover:bg-primary-light rounded-lg transition-colors ml-0.5 cursor-pointer focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
            >
              Today
            </button>
          </div>
        </div>

        {/* Right: Scale switcher, Filter toggle & CTA */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* View Scale Switcher (Synced with Dashboard SegmentedTabs) */}
          <SegmentedTabs
            tabs={modes}
            activeTab={viewMode}
            onChange={onViewModeChange}
            ariaLabel="Timeline view scale"
          />

          {/* Filter Toggle Button */}
          <button
            type="button"
            onClick={() => setShowFilters((prev) => !prev)}
            aria-label="Toggle filters"
            aria-expanded={showFilters}
            title="Toggle filters"
            className={`w-10 h-10 rounded-xl border flex items-center justify-center transition-all relative cursor-pointer shrink-0 shadow-[0_2px_10px_-2px_rgba(15,23,42,0.04)] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30 ${
              showFilters || hasActiveFilters
                ? "border-primary/40 bg-primary-light/70 text-primary"
                : "bg-white border-slate-200/90 text-slate-600 hover:border-primary/30 hover:text-primary"
            }`}
          >
            <Filter size={16} />
            {hasActiveFilters && (
              <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-primary" />
            )}
          </button>

          {/* Add Milestone / Task CTA (Shared Button) */}
          <Button
            variant="primary"
            size="md"
            leftIcon={Plus}
            onClick={onAddTask}
          >
            Add Milestone
          </Button>
        </div>
      </div>

      {/* Expandable Filter Controls Bar */}
      {showFilters && (
        <div className="p-3.5 sm:p-4 bg-white rounded-2xl border border-slate-200/90 shadow-[0_2px_10px_-2px_rgba(15,23,42,0.04)] animate-in fade-in slide-in-from-top-2 duration-150">
          <div className="flex flex-wrap items-center gap-3">
            {/* Search Input */}
            <div className="relative flex-1 min-w-48">
              <Search
                size={15}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={filters.search}
                onChange={(e) => onFilterChange?.("search", e.target.value)}
                placeholder="Search tasks by name or tag..."
                className="w-full h-10 pl-10 pr-3.5 text-xs sm:text-sm bg-slate-50 border border-slate-200/90 rounded-xl text-slate-900 placeholder:text-slate-400 transition-colors focus:bg-white focus:border-primary focus:outline-none focus:ring-3 focus:ring-primary/15"
              />
            </div>

            {/* Filter by Project */}
            <div className="min-w-40 flex-1 sm:flex-initial">
              <select
                aria-label="Filter by project"
                value={filters.project}
                onChange={(e) => onFilterChange?.("project", e.target.value)}
                className={SELECT_FIELD_CLASS}
              >
                <option value="ALL">All Projects</option>
                {projects.map((p) => (
                  <option key={p.id || p._id} value={p.id || p._id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Filter by Status */}
            <div className="min-w-36 flex-1 sm:flex-initial">
              <select
                aria-label="Filter by status"
                value={filters.status}
                onChange={(e) => onFilterChange?.("status", e.target.value)}
                className={SELECT_FIELD_CLASS}
              >
                <option value="ALL">All Statuses</option>
                <option value="TODO">To Do</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="IN_REVIEW">In Review</option>
                <option value="COMPLETED">Completed</option>
              </select>
            </div>

            {/* Filter by Priority */}
            <div className="min-w-36 flex-1 sm:flex-initial">
              <select
                aria-label="Filter by priority"
                value={filters.priority}
                onChange={(e) => onFilterChange?.("priority", e.target.value)}
                className={SELECT_FIELD_CLASS}
              >
                <option value="ALL">All Priorities</option>
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="URGENT">Urgent</option>
              </select>
            </div>

            {/* Reset Filters */}
            {hasActiveFilters && (
              <Button
                variant="ghost"
                size="sm"
                leftIcon={RotateCcw}
                onClick={onResetFilters}
                className="h-10 px-3 rounded-xl text-slate-600"
              >
                Reset
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default TimelineHeader;
