import React from "react";

/**
 * Shared UI Component: SegmentedTabs
 * Zero-shift segmented tablist with locked height, border, and padding
 * so switching active states causes zero width/height layout shift.
 */
export const SegmentedTabs = ({
  tabs = [],
  activeTab,
  onChange,
  ariaLabel,
  fullWidthGrid = false,
  className = "",
}) => {
  const normalizedTabs = tabs.map((tab) =>
    typeof tab === "string" ? { id: tab, label: tab } : tab,
  );

  const containerLayout = fullWidthGrid
    ? "inline-grid items-center gap-1"
    : "inline-flex flex-wrap items-center gap-1";

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      style={
        fullWidthGrid && normalizedTabs.length > 0
          ? {
              gridTemplateColumns: `repeat(${normalizedTabs.length}, minmax(0, 1fr))`,
            }
          : undefined
      }
      className={`${containerLayout} rounded-xl bg-surface-subtle p-1 border border-border-default ${className}`}
    >
      {normalizedTabs.map((tab) => {
        const isActive = activeTab === tab.id;
        const TabIcon = tab.icon;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange?.(tab.id)}
            className={`inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold text-center whitespace-nowrap border transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30 ${
              isActive
                ? "t-surface-primary text-white"
                : "border-transparent bg-transparent text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
            }`}
          >
            {TabIcon && <TabIcon size={13} aria-hidden="true" />}
            <span>{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
};

export default SegmentedTabs;
