import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "./Button.jsx";

/**
 * Shared UI Component: Pagination
 * Layer: shared/components/ui/
 * Standard numbered pagination built on the shared tactile Button system ("t-surface").
 *
 * @param {number} currentPage - Active page index (1-based)
 * @param {number} totalPages - Total number of pages
 * @param {function} onPageChange - Callback triggered when a page or arrow is clicked
 * @param {string} className - Optional extra classes for the outer nav container
 */
export function Pagination({
  currentPage = 1,
  totalPages = 1,
  onPageChange,
  className = "",
}) {
  if (!totalPages || totalPages < 1) {
    return null;
  }

  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);

  // Generate numbered sequence with ellipses
  const getPageNumbers = () => {
    const pages = [];

    if (totalPages <= 5) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      pages.push(1);

      if (safeCurrentPage > 3) {
        pages.push("...");
      }

      const start = Math.max(2, safeCurrentPage - 1);
      const end = Math.min(totalPages - 1, safeCurrentPage + 1);

      for (let i = start; i <= end; i++) {
        if (!pages.includes(i)) pages.push(i);
      }

      if (safeCurrentPage < totalPages - 2) {
        pages.push("...");
      }

      if (!pages.includes(totalPages)) {
        pages.push(totalPages);
      }
    }

    return pages;
  };

  const handlePageSelect = (page) => {
    if (page === safeCurrentPage) return;
    onPageChange?.(page);
  };

  const handlePrev = () => {
    if (safeCurrentPage > 1) {
      onPageChange?.(safeCurrentPage - 1);
    }
  };

  const handleNext = () => {
    if (safeCurrentPage < totalPages) {
      onPageChange?.(safeCurrentPage + 1);
    }
  };

  const pages = getPageNumbers();

  return (
    <nav
      aria-label="Pagination"
      className={[
        "flex items-center justify-between gap-2 w-full font-sans select-none",
        "px-3.5 py-2.5 sm:px-4 sm:py-3 rounded-2xl",
        "bg-surface-card border border-border-default/90",
        "shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_1px_2px_rgba(15,23,42,0.04),var(--shadow-card)]",
        "ring-1 ring-slate-900/2.5",
        "dark:bg-[#151922] dark:border-white/10 dark:ring-white/4",
        "dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.05),0_4px_16px_rgba(0,0,0,0.28)]",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {/* Previous Button — uses shared Button secondary ("t-surface-neutral") */}
      <Button
        type="button"
        variant="secondary"
        size="md"
        leftIcon={ChevronLeft}
        onClick={handlePrev}
        disabled={safeCurrentPage <= 1}
        aria-label="Previous page"
        className="rounded-lg font-semibold disabled:cursor-not-allowed enabled:hover:bg-primary-light enabled:hover:text-primary-hover enabled:hover:border-primary-subtle dark:enabled:hover:bg-primary/15 dark:enabled:hover:text-[#93c5fd] dark:enabled:hover:border-primary/40"
      >
        <span className="hidden sm:inline">Previous</span>
      </Button>

      {/* Numbered Pages — framed in a subtle bordered track */}
      <div className="flex items-center gap-1 rounded-xl border border-border-subtle bg-surface-input/70 p-1 dark:border-white/6 dark:bg-white/3">
        {pages.map((page, idx) => {
          if (page === "...") {
            return (
              <span
                key={`ellipsis-${idx}`}
                aria-hidden="true"
                className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center text-xs font-semibold text-slate-400 dark:text-slate-500 select-none"
              >
                ...
              </span>
            );
          }

          const isCurrent = page === safeCurrentPage;

          return (
            <Button
              key={`page-${page}`}
              type="button"
              variant={isCurrent ? "primary" : "ghost"}
              size="sm"
              onClick={() => handlePageSelect(page)}
              aria-label={`Page ${page}`}
              aria-current={isCurrent ? "page" : undefined}
              className={
                isCurrent
                  ? "w-8 h-8 sm:w-9 sm:h-9 p-0 rounded-lg font-semibold"
                  : "w-8 h-8 sm:w-9 sm:h-9 p-0 rounded-lg font-semibold hover:border-border-default/80 dark:hover:border-white/15"
              }
            >
              {page}
            </Button>
          );
        })}
      </div>

      {/* Next Button — uses shared Button secondary ("t-surface-neutral") */}
      <Button
        type="button"
        variant="secondary"
        size="md"
        rightIcon={ChevronRight}
        onClick={handleNext}
        disabled={safeCurrentPage >= totalPages}
        aria-label="Next page"
        className="rounded-lg font-semibold disabled:cursor-not-allowed enabled:hover:bg-primary-light enabled:hover:text-primary-hover enabled:hover:border-primary-subtle dark:enabled:hover:bg-primary/15 dark:enabled:hover:text-[#93c5fd] dark:enabled:hover:border-primary/40"
      >
        <span className="hidden sm:inline">Next</span>
      </Button>
    </nav>
  );
}

export default Pagination;
