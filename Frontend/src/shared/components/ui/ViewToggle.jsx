import React from "react";
import { LayoutGrid, List } from "lucide-react";

const DEFAULT_OPTIONS = [
  { value: "grid", label: "Grid view", icon: LayoutGrid },
  { value: "list", label: "List view", icon: List },
];

const SIZE_CLASSES = {
  sm: {
    container: "h-9 max-h-10",
    button: "w-7 h-7",
    icon: "w-3.5 h-3.5",
  },
  md: {
    container: "h-[40px] max-h-10",
    button: "w-8 h-8",
    icon: "w-4 h-4",
  },
};

/**
 * Shared UI Component: ViewToggle
 * Accessible, zero-shift icon toggle for switching between display modes (e.g. grid / list).
 */
export const ViewToggle = ({
  value,
  view,
  onChange,
  options = DEFAULT_OPTIONS,
  ariaLabel,
  "aria-label": ariaLabelProp,
  size = "md",
  className = "",
}) => {
  const activeValue = value ?? view ?? "grid";
  const resolvedSize = SIZE_CLASSES[size] || SIZE_CLASSES.md;
  const resolvedAriaLabel = ariaLabelProp || ariaLabel || "View mode";

  const normalizedOptions = options.map((opt) => ({
    ...opt,
    value: opt.value ?? opt.id,
  }));

  return (
    <div
      role="group"
      aria-label={resolvedAriaLabel}
      className={`inline-flex items-center gap-1 p-0.75 rounded-lg bg-surface-subtle/50 border border-border-default ${resolvedSize.container} self-start sm:self-auto shrink-0 ${className}`.trim()}
    >
      {normalizedOptions.map((opt) => {
        const isActive = activeValue === opt.value;
        const Icon = opt.icon;

        return (
          <button
            key={opt.value}
            type="button"
            aria-label={opt.label}
            aria-pressed={isActive}
            title={opt.title || opt.label}
            onClick={() => onChange?.(opt.value)}
            className={`inline-flex items-center justify-center rounded-md border box-border shrink-0 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30 ${resolvedSize.button} ${
              isActive
                ? "t-surface-neutral text-primary"
                : "border-transparent bg-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            {Icon && (
              <Icon
                className={`${resolvedSize.icon} shrink-0`}
                aria-hidden="true"
              />
            )}
          </button>
        );
      })}
    </div>
  );
};

export default ViewToggle;
