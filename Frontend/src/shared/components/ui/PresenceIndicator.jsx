import React from "react";
import { MinusCircle, Moon } from "lucide-react";

const SIZE_MAP = {
  xs: { dot: "w-2.5 h-2.5", icon: "w-2.5 h-2.5" },
  sm: { dot: "w-3 h-3", icon: "w-3 h-3" },
  md: { dot: "w-3.5 h-3.5", icon: "w-3.5 h-3.5" },
  lg: { dot: "w-4 h-4", icon: "w-4 h-4" },
};

const LABEL_MAP = {
  online: "Online",
  idle: "Idle",
  dnd: "Do Not Disturb",
  invisible: "Invisible",
  offline: "Offline",
};

/**
 * Shared PresenceIndicator component rendering the exact status icons:
 * - online: green dot
 * - idle: amber moon
 * - dnd: rose minus-circle
 * - invisible / offline: hollow slate ring
 */
export const PresenceIndicator = ({
  status = "online",
  size = "sm",
  compact = false,
  withRing = false,
  className = "",
}) => {
  const resolvedSize = compact ? "xs" : size;
  const dims = SIZE_MAP[resolvedSize] || SIZE_MAP.sm;
  const normalized = String(status || "offline").toLowerCase();
  const title = LABEL_MAP[normalized] || "Offline";

  let indicator = null;
  if (normalized === "idle") {
    indicator = (
      <Moon
        className={`${dims.icon} text-amber-500 fill-amber-500 shrink-0`}
        aria-hidden="true"
      />
    );
  } else if (normalized === "dnd") {
    indicator = (
      <MinusCircle
        className={`${dims.icon} text-rose-500 shrink-0`}
        aria-hidden="true"
      />
    );
  } else if (normalized === "invisible" || normalized === "offline") {
    indicator = (
      <span
        className={`${dims.dot} block rounded-full border-2 border-slate-400 bg-white shrink-0`}
        aria-hidden="true"
      />
    );
  } else {
    indicator = (
      <span
        className={`${dims.dot} block rounded-full bg-emerald-500 shrink-0`}
        aria-hidden="true"
      />
    );
  }

  if (withRing) {
    return (
      <span
        title={title}
        className={`inline-flex items-center justify-center rounded-full bg-white ring-2 ring-white ${className}`}
      >
        {indicator}
      </span>
    );
  }

  return (
    <span title={title} className={`inline-flex items-center justify-center ${className}`}>
      {indicator}
    </span>
  );
};

export default PresenceIndicator;
