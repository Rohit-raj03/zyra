import React from "react";

/**
 * Shared Dashboard Component: StatCard
 * Layer: features/dashboard/components/
 * Responsibility: Unified KPI card with tactile icon container hover & subtle border,
 * consistent rounded-xl geometry, and optional interactive filter action.
 */
export const StatCard = ({
  title,
  icon: Icon,
  iconTone = "primary", // "primary" | "rose"
  onClick = null,
  isActive = false,
  activeTone = "primary", // "primary" | "rose"
  children,
}) => {
  const iconBadgeClass =
    iconTone === "rose"
      ? "t-icon-badge-rose text-accent-rose group-hover:border-accent-rose/40"
      : "t-icon-badge text-primary group-hover:border-primary/35";

  const interactiveBorderClass = isActive
    ? activeTone === "rose"
      ? "border-accent-rose/60 ring-1 ring-accent-rose/20"
      : "border-primary/50 ring-1 ring-primary/15"
    : "border-border-default hover:border-border-highlight";

  const cardBody = (
    <>
      <div className="flex items-center justify-between gap-3 w-full">
        <span className="text-xs font-semibold text-slate-500">{title}</span>
        <span
          className={`${iconBadgeClass} h-9 w-9 rounded-xl flex items-center justify-center shrink-0 transition-all duration-150 ease-out group-hover:scale-105 group-hover:shadow-sm`}
        >
          {Icon && <Icon size={17} strokeWidth={1.9} />}
        </span>
      </div>
      {children}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`w-full min-w-0 group text-left bg-surface-card border rounded-xl p-3.5 sm:p-4 shadow-(--shadow-card) flex flex-col justify-between gap-2.5 transition-all duration-150 ease-out cursor-pointer active:scale-[0.99] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30 ${interactiveBorderClass}`}
      >
        {cardBody}
      </button>
    );
  }

  return (
    <div className="w-full min-w-0 group bg-surface-card border border-border-default rounded-xl p-3.5 sm:p-4 shadow-(--shadow-card) flex flex-col justify-between gap-2.5 transition-all duration-150 ease-out hover:border-border-highlight">
      {cardBody}
    </div>
  );
};

export default StatCard;
