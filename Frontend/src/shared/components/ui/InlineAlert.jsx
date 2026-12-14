import React from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Info,
} from "lucide-react";

const VARIANT_STYLES = {
  error: {
    container: "bg-rose-50 text-rose-700 border-rose-200",
    icon: AlertCircle,
    iconClass: "text-rose-500",
    role: "alert",
  },
  warning: {
    container: "bg-amber-50 text-amber-800 border-amber-200",
    icon: Clock,
    iconClass: "text-amber-600",
    role: "alert",
  },
  success: {
    container: "bg-emerald-50 text-emerald-700 border-emerald-200",
    icon: CheckCircle2,
    iconClass: "text-emerald-600",
    role: "status",
  },
  info: {
    container: "bg-primary-light text-primary-hover border-primary-subtle",
    icon: Info,
    iconClass: "text-primary",
    role: "status",
  },
};

/**
 * Shared UI Component: InlineAlert
 * Unified error, warning, success, and info callout banner with matching icon,
 * subtle tinted border (rounded-xl), and optional action slot.
 */
export const InlineAlert = ({
  variant = "error",
  message,
  children,
  action = null,
  className = "",
}) => {
  const content = message ?? children;
  if (!content) return null;

  const config = VARIANT_STYLES[variant] || VARIANT_STYLES.error;
  const Icon = config.icon;

  return (
    <div
      role={config.role}
      className={`p-3 rounded-xl border text-xs font-medium flex items-center justify-between gap-3 transition-all text-left ${config.container} ${className}`}
    >
      <div className="flex items-start gap-2.5 min-w-0 flex-1">
        <Icon size={16} aria-hidden="true" className={`shrink-0 mt-0.5 ${config.iconClass}`} />
        <div className="leading-snug flex-1 min-w-0">
          {typeof content === "string" ? <p>{content}</p> : content}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
};

export default InlineAlert;
