import React, { useRef, useState, useEffect, useCallback } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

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
  scrollable = false,
  roundedClass = "rounded-xl",
  tabRoundedClass = "rounded-lg",
  className = "",
}) => {
  const scrollRef = useRef(null);
  const [scrollEdges, setScrollEdges] = useState({ left: false, right: false });

  const updateScrollEdges = useCallback(() => {
    const el = scrollRef.current;
    if (!el || !scrollable) {
      setScrollEdges((prev) =>
        prev.left || prev.right ? { left: false, right: false } : prev,
      );
      return;
    }
    const maxScroll = el.scrollWidth - el.clientWidth;
    const left = el.scrollLeft > 2;
    const right = maxScroll - el.scrollLeft > 2;
    setScrollEdges((prev) =>
      prev.left === left && prev.right === right ? prev : { left, right },
    );
  }, [scrollable]);

  useEffect(() => {
    if (!scrollable) return undefined;
    updateScrollEdges();
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", updateScrollEdges);
      return () => window.removeEventListener("resize", updateScrollEdges);
    }
    const observer = new ResizeObserver(updateScrollEdges);
    observer.observe(el);
    return () => observer.disconnect();
  }, [scrollable, tabs.length, updateScrollEdges]);

  const scrollByStep = (direction) => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollBy({ left: direction * 140, behavior: "smooth" });
  };

  const normalizedTabs = tabs.map((tab) =>
    typeof tab === "string" ? { id: tab, label: tab } : tab,
  );

  const containerLayout = fullWidthGrid
    ? "grid w-full items-center gap-1"
    : scrollable
      ? "inline-flex max-md:flex max-md:w-full max-md:max-w-full max-md:flex-nowrap max-md:overflow-x-auto max-md:no-scrollbar max-md:border-0 md:flex-wrap items-center gap-1"
      : "inline-flex flex-wrap items-center gap-1";

  const tablist = (
    <div
      ref={scrollRef}
      role="tablist"
      aria-label={ariaLabel}
      onScroll={scrollable ? updateScrollEdges : undefined}
      style={
        fullWidthGrid && normalizedTabs.length > 0
          ? {
              gridTemplateColumns: `repeat(${normalizedTabs.length}, minmax(0, 1fr))`,
            }
          : undefined
      }
      className={`${containerLayout} ${roundedClass} bg-surface-subtle p-1 border border-border-default ${className}`}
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
            className={`inline-flex items-center justify-center gap-1.5 h-8 px-3 ${tabRoundedClass} text-xs font-semibold text-center whitespace-nowrap shrink-0 border transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30 ${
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

  if (!scrollable) return tablist;

  return (
    <div className="relative max-md:w-full max-md:min-w-0 max-md:overflow-hidden max-md:rounded-xl max-md:border max-md:border-border-default max-md:bg-surface-subtle md:inline-block">
      {tablist}
      {scrollEdges.left && (
        <button
          type="button"
          onClick={() => scrollByStep(-1)}
          aria-label="Scroll tabs left"
          className="md:hidden absolute inset-y-0 left-0 w-10 pl-1 flex items-center justify-start bg-gradient-to-r from-surface-subtle from-45% via-surface-subtle/90 via-70% to-transparent text-slate-500 hover:text-slate-800 cursor-pointer z-10"
        >
          <ChevronLeft size={14} strokeWidth={2.25} aria-hidden="true" />
        </button>
      )}
      {scrollEdges.right && (
        <button
          type="button"
          onClick={() => scrollByStep(1)}
          aria-label="Scroll tabs right"
          className="md:hidden absolute inset-y-0 right-0 w-10 pr-1 flex items-center justify-end bg-gradient-to-l from-surface-subtle from-45% via-surface-subtle/90 via-70% to-transparent text-slate-500 hover:text-slate-800 cursor-pointer z-10"
        >
          <ChevronRight size={14} strokeWidth={2.25} aria-hidden="true" />
        </button>
      )}
    </div>
  );
};

export default SegmentedTabs;
