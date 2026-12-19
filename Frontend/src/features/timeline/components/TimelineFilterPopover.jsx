import React, { useState, useEffect, useRef } from "react";
import { X } from "lucide-react";
import { DEFAULT_TIMELINE_FILTERS } from "../utils/timelineDateUtils.js";

const STATUS_OPTIONS = [
  { key: "TODO", label: "To Do" },
  { key: "IN_PROGRESS", label: "In Progress" },
  { key: "COMPLETED", label: "Completed" },
];

const SELECT_CLASS =
  "w-full h-9 px-2.5 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-lg transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer";

/**
 * Feature Component: TimelineFilterPopover
 * Layer: features/timeline/components/
 * Responsibility: Compact 300px multi-filter popover matching the Zyra Filter Work Items
 * design: Project, multi-select Status checkboxes, Priority & Assignee, Completed & Overdue
 * toggles, and Reset / Apply Filters footer.
 */
export const TimelineFilterPopover = ({
  isOpen,
  onClose,
  filters,
  onApply,
  onReset,
  projects = [],
  assignees = [],
  anchorRef,
  containerRef,
}) => {
  const [draft, setDraft] = useState(filters);
  const [coords, setCoords] = useState({ top: 0, left: 16, width: 320 });
  const panelRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;

    setDraft({
      ...DEFAULT_TIMELINE_FILTERS,
      ...filters,
      statuses: Array.isArray(filters.statuses) ? filters.statuses : [],
    });

    const updateCoords = () => {
      if (!anchorRef?.current || typeof window === "undefined") return;
      const rect = anchorRef.current.getBoundingClientRect();
      const containerRect = containerRef?.current?.getBoundingClientRect();
      const panelHeight = panelRef.current?.offsetHeight || 390;
      const targetWidth = containerRect
        ? Math.min(containerRect.width, window.innerWidth - 24)
        : Math.min(340, window.innerWidth - 24);
      let left = containerRect ? containerRect.left : rect.left;
      if (left + targetWidth > window.innerWidth - 12) {
        left = Math.max(12, window.innerWidth - targetWidth - 12);
      }

      const spaceBelow = window.innerHeight - rect.bottom - 16;
      const spaceAbove = rect.top - 16;
      let top;
      if (spaceBelow >= panelHeight || spaceBelow >= spaceAbove) {
        top = Math.max(12, Math.min(rect.bottom + 8, window.innerHeight - panelHeight - 12));
      } else {
        top = Math.max(12, rect.top - panelHeight - 8);
      }
      setCoords({ top, left, width: targetWidth });
    };

    updateCoords();

    let rafId = null;
    const handleScrollOrResize = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(updateCoords);
    };

    window.addEventListener("scroll", handleScrollOrResize, true);
    window.addEventListener("resize", handleScrollOrResize);
    return () => {
      window.removeEventListener("scroll", handleScrollOrResize, true);
      window.removeEventListener("resize", handleScrollOrResize);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [isOpen, filters, anchorRef, containerRef]);

  useEffect(() => {
    if (!isOpen) return undefined;

    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };

    const handleClickOutside = (e) => {
      if (
        panelRef.current &&
        !panelRef.current.contains(e.target) &&
        (!anchorRef?.current || !anchorRef.current.contains(e.target))
      ) {
        onClose?.();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen, onClose, anchorRef]);

  if (!isOpen) return null;

  const updateDraft = (key, value) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const toggleStatus = (statusKey) => {
    setDraft((prev) => {
      const current = Array.isArray(prev.statuses) ? prev.statuses : [];
      const next = current.includes(statusKey)
        ? current.filter((s) => s !== statusKey)
        : [...current, statusKey];
      return { ...prev, statuses: next, status: "ALL" };
    });
  };

  const handleApply = (e) => {
    e.preventDefault();
    onApply?.(draft);
    onClose?.();
  };

  const handleReset = () => {
    setDraft(DEFAULT_TIMELINE_FILTERS);
    onReset?.();
    onClose?.();
  };

  const showCompleted = draft.completedMode !== "HIDE";

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-label="Filter work items"
      style={{
        position: "fixed",
        top: `${coords.top}px`,
        left: `${coords.left}px`,
        width: `${coords.width}px`,
      }}
      className="max-w-[calc(100vw-1.5rem)] max-h-[calc(100vh-24px)] overflow-y-auto bg-white rounded-lg border border-slate-200 shadow-(--shadow-elevated) p-4 z-50"
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
          Filter Work Items
        </h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close filters"
          className="text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
        >
          <X size={16} />
        </button>
      </div>

      <form onSubmit={handleApply} className="space-y-3 text-xs">
        {/* Project */}
        <div>
          <label
            htmlFor="tl-filter-project"
            className="block font-semibold text-slate-700 mb-1"
          >
            Project
          </label>
          <select
            id="tl-filter-project"
            value={draft.project}
            onChange={(e) => updateDraft("project", e.target.value)}
            className={SELECT_CLASS}
          >
            <option value="ALL">All Projects</option>
            {projects.map((p) => (
              <option key={p.id || p._id} value={p.id || p._id}>
                {p.name}
              </option>
            ))}
            <option value="INDIVIDUAL">Individual Tasks</option>
          </select>
        </div>

        {/* Status Checkboxes */}
        <div>
          <span className="block font-semibold text-slate-700 mb-1.5">
            Status
          </span>
          <div className="flex flex-wrap gap-3">
            {STATUS_OPTIONS.map((opt) => {
              const checked =
                Array.isArray(draft.statuses) &&
                draft.statuses.includes(opt.key);
              return (
                <label
                  key={opt.key}
                  className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleStatus(opt.key)}
                    className="rounded border-slate-300 text-primary focus:ring-primary/30 cursor-pointer"
                  />
                  <span>{opt.label}</span>
                </label>
              );
            })}
          </div>
        </div>

        {/* Priority & Assignee */}
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label
              htmlFor="tl-filter-priority"
              className="block font-semibold text-slate-700 mb-1"
            >
              Priority
            </label>
            <select
              id="tl-filter-priority"
              value={draft.priority}
              onChange={(e) => updateDraft("priority", e.target.value)}
              className={SELECT_CLASS}
            >
              <option value="ALL">Any</option>
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
              <option value="URGENT">Urgent</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="tl-filter-assignee"
              className="block font-semibold text-slate-700 mb-1"
            >
              Assignee
            </label>
            <select
              id="tl-filter-assignee"
              value={draft.assignee}
              onChange={(e) => updateDraft("assignee", e.target.value)}
              className={SELECT_CLASS}
            >
              <option value="ALL">Anyone</option>
              <option value="UNASSIGNED">Unassigned</option>
              {assignees.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Start Date & Due Date */}
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label
              htmlFor="tl-filter-start-date"
              className="block font-semibold text-slate-700 mb-1"
            >
              Start Date
            </label>
            <input
              id="tl-filter-start-date"
              type="date"
              value={draft.startDate}
              onChange={(e) => updateDraft("startDate", e.target.value)}
              className={SELECT_CLASS}
            />
          </div>

          <div>
            <label
              htmlFor="tl-filter-due-date"
              className="block font-semibold text-slate-700 mb-1"
            >
              Due Date
            </label>
            <input
              id="tl-filter-due-date"
              type="date"
              value={draft.dueDate}
              onChange={(e) => updateDraft("dueDate", e.target.value)}
              className={SELECT_CLASS}
            />
          </div>
        </div>

        {/* Completed & Overdue */}
        <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
          <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700">
            <input
              type="checkbox"
              checked={showCompleted}
              onChange={(e) =>
                updateDraft("completedMode", e.target.checked ? "ALL" : "HIDE")
              }
              className="rounded border-slate-300 text-primary focus:ring-primary/30 cursor-pointer"
            />
            <span>Completed</span>
          </label>

          <label className="inline-flex items-center gap-1.5 cursor-pointer text-red-600 font-medium">
            <input
              type="checkbox"
              checked={Boolean(draft.overdueOnly)}
              onChange={(e) => updateDraft("overdueOnly", e.target.checked)}
              className="rounded border-slate-300 text-red-500 focus:ring-red-500/30 cursor-pointer"
            />
            <span>Overdue only</span>
          </label>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between mt-3 pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={handleReset}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            Reset
          </button>
          <button
            type="submit"
            className="px-4 py-1.5 rounded-lg text-xs font-semibold text-white bg-primary hover:bg-primary-hover transition-colors cursor-pointer shadow-xs"
          >
            Apply Filters
          </button>
        </div>
      </form>
    </div>
  );
};

export default TimelineFilterPopover;
