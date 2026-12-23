import React, { useRef } from "react";
import { ChevronLeft, ChevronRight, Calendar, Plus } from "lucide-react";
import { Button } from "../../../shared/components/ui/Button.jsx";
import { SegmentedTabs } from "../../../shared/components/ui/SegmentedTabs.jsx";
import { BRAND } from "../../../shared/constants/branding.js";
import { toISODate } from "../utils/timelineDateUtils.js";

/**
 * Top Page Header: Title and subtitle.
 */
export const TimelineHeader = () => {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
          Timeline &amp; Schedule
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Project roadmap, deliverable tracks, and Gantt milestone schedule
          &bull; {BRAND.PRODUCT_SHORT_ATTRIBUTION}
        </p>
      </div>
    </div>
  );
};

/**
 * Unified Single-Row Toolbar rendered inside the top of the Timeline Card.
 */
export const TimelineToolbar = ({
  rangeTitle = "Timeline",
  anchorDate = new Date(),
  onAnchorDateChange,
  viewMode = "Week",
  onViewModeChange,
  onPrev,
  onNext,
  onToday,
  onOpenCreateMeeting,
  onAddTask,
}) => {
  const dateInputRef = useRef(null);
  const modes = ["Day", "Week", "Month", "Quarter"];

  const handleOpenDatePicker = () => {
    const input = dateInputRef.current;
    if (!input) return;
    if (typeof input.showPicker === "function") {
      try {
        input.showPicker();
        return;
      } catch {
        // Fallback below
      }
    }
    input.focus();
    input.click();
  };

  const handleDateSelect = (e) => {
    const val = e.target.value;
    if (!val) return;
    const [y, m, d] = val.split("-").map(Number);
    if (y && m && d) {
      onAnchorDateChange?.(new Date(y, m - 1, d));
    }
  };

  return (
    <div className="p-3 border-b border-slate-200/80 bg-white flex flex-wrap xl:flex-nowrap items-center justify-between gap-3">
      {/* Left Group: Date Navigation Pill (aligned to left panel width) + View Switcher */}
      <div className="flex flex-wrap sm:flex-nowrap items-center gap-6 w-full lg:w-auto min-w-0">
        <div className="inline-flex items-center justify-between gap-0.5 bg-slate-50/90 p-1 rounded-xl border border-slate-200/80 w-full md:w-66.5 lg:w-71.5 xl:w-76.5 shrink-0">
          <button
            type="button"
            onClick={onPrev}
            title={`Previous ${viewMode.toLowerCase()}`}
            aria-label={`Previous ${viewMode.toLowerCase()}`}
            className="w-7 h-8 rounded-lg flex items-center justify-center hover:bg-white text-slate-500 hover:text-slate-900 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
          >
            <ChevronLeft size={15} />
          </button>

          <div className="relative flex items-center flex-1 min-w-0">
            <button
              type="button"
              onClick={handleOpenDatePicker}
              title="Jump to date"
              className="w-full h-8 px-2 rounded-lg text-xs font-bold text-slate-700 hover:bg-white hover:text-primary flex items-center gap-1.5 justify-center tabular-nums whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
            >
              <Calendar size={13} className="text-primary shrink-0" />
              <span className="truncate">{rangeTitle}</span>
            </button>
            <input
              ref={dateInputRef}
              type="date"
              aria-label="Select timeline date"
              value={toISODate(anchorDate)}
              onChange={handleDateSelect}
              className="sr-only"
              tabIndex={-1}
            />
          </div>

          <button
            type="button"
            onClick={onNext}
            title={`Next ${viewMode.toLowerCase()}`}
            aria-label={`Next ${viewMode.toLowerCase()}`}
            className="w-7 h-8 rounded-lg flex items-center justify-center hover:bg-white text-slate-500 hover:text-slate-900 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
          >
            <ChevronRight size={15} />
          </button>

          <div
            className="w-px h-4 bg-slate-200 mx-0.5 shrink-0"
            aria-hidden="true"
          />

          <button
            type="button"
            onClick={onToday}
            className="h-8 px-2.5 text-xs font-semibold text-primary hover:bg-primary-light rounded-lg transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
          >
            Today
          </button>
        </div>

        <SegmentedTabs
          tabs={modes}
          activeTab={viewMode}
          onChange={onViewModeChange}
          ariaLabel="Timeline view scale"
          className="flex-nowrap! shrink-0"
        />
      </div>

      {/* Right Group: Create Meeting Link + Add Milestone (Side by side, identical h-10 & width) */}
      <div className="grid grid-cols-2 gap-2.5 w-full lg:w-auto shrink-0">
        <button
          type="button"
          onClick={onOpenCreateMeeting}
          className="t-surface-neutral h-10 px-4 rounded-lg text-sm font-medium tracking-[-0.01em] inline-flex items-center justify-center gap-2 w-full whitespace-nowrap text-slate-700 hover:text-slate-900 transition-all duration-150 cursor-pointer select-none focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30 active:scale-[0.985]"
        >
          <img
            src="/Google_Meet_icon.svg"
            alt="Google Meet"
            className="w-5 h-5 shrink-0"
          />
          <span>Create Meeting Link</span>
        </button>

        <Button
          variant="primary"
          size="md"
          leftIcon={Plus}
          onClick={onAddTask}
          className="w-full h-10 whitespace-nowrap"
        >
          Add Milestone
        </Button>
      </div>
    </div>
  );
};

export default TimelineHeader;
