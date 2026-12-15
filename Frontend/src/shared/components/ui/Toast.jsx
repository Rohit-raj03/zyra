import React, { useEffect, useRef, useState, useCallback } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  RotateCw,
  X,
  XCircle,
} from "lucide-react";

const VARIANT_STYLES = {
  success: {
    bg: "#f0fdf4",
    border: "#bbf7d0",
    shadow: "0 8px 24px -4px rgba(16, 185, 129, 0.14)",
    iconBoxBg: "#dcfce7",
    iconBoxBorder: "#86efac",
    iconColor: "#059669",
    textColor: "#065f46",
    subtextColor: "#065f46",
    closeColor: "#059669",
    closeHoverBg: "#dcfce7",
    trackBg: "#dcfce7",
    fillBg: "#10b981",
    Icon: CheckCircle2,
    defaultDuration: 3500,
  },
  failed: {
    bg: "#fef2f2",
    border: "#fecaca",
    shadow: "0 8px 24px -4px rgba(239, 68, 68, 0.14)",
    iconBoxBg: "#fee2e2",
    iconBoxBorder: "#fca5a5",
    iconColor: "#dc2626",
    textColor: "#991b1b",
    subtextColor: "#991b1b",
    closeColor: "#dc2626",
    closeHoverBg: "#fee2e2",
    trackBg: "#fee2e2",
    fillBg: "#ef4444",
    Icon: XCircle,
    defaultDuration: 3500,
  },
  pending: {
    bg: "#eff6ff",
    border: "#bfdbfe",
    shadow: "0 8px 24px -4px rgba(63, 150, 253, 0.14)",
    iconBoxBg: "#dbeafe",
    iconBoxBorder: "#93c5fd",
    iconColor: "#2563eb",
    textColor: "#1e40af",
    subtextColor: "#1e40af",
    closeColor: "#2563eb",
    closeHoverBg: "#dbeafe",
    trackBg: "#dbeafe",
    fillBg: "#3f96fd",
    Icon: Loader2,
    defaultDuration: 0,
  },
  warning: {
    bg: "#fffbeb",
    border: "#fde68a",
    shadow: "0 8px 24px -4px rgba(245, 158, 11, 0.14)",
    iconBoxBg: "#fef3c7",
    iconBoxBorder: "#fcd34d",
    iconColor: "#d97706",
    textColor: "#92400e",
    subtextColor: "#92400e",
    closeColor: "#d97706",
    closeHoverBg: "#fef3c7",
    trackBg: "#fef3c7",
    fillBg: "#f59e0b",
    Icon: AlertTriangle,
    defaultDuration: 3500,
  },
  retry: {
    bg: "#fff7ed",
    border: "#fed7aa",
    shadow: "0 8px 24px -4px rgba(249, 115, 22, 0.14)",
    iconBoxBg: "#ffedd5",
    iconBoxBorder: "#fdba74",
    iconColor: "#ea580c",
    textColor: "#9a3412",
    subtextColor: "#c2410c",
    retryBg: "#f97316",
    retryHoverBg: "#ea580c",
    retryText: "#ffffff",
    closeColor: "#ea580c",
    closeHoverBg: "#ffedd5",
    trackBg: "#ffedd5",
    fillBg: "#f97316",
    Icon: RefreshCw,
    defaultDuration: 4500,
  },
};

export const Toast = ({
  id,
  variant = "success",
  message,
  subtext,
  duration,
  onRetry,
  onDismiss,
}) => {
  const style = VARIANT_STYLES[variant] || VARIANT_STYLES.success;
  const Icon = style.Icon;
  const isPending = variant === "pending";
  const resolvedDuration =
    typeof duration === "number" ? duration : style.defaultDuration;

  const [isPaused, setIsPaused] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isTruncated, setIsTruncated] = useState(false);
  const [isExiting, setIsExiting] = useState(false);
  const [isCloseHovered, setIsCloseHovered] = useState(false);
  const [isRetryHovered, setIsRetryHovered] = useState(false);

  const timerRef = useRef(null);
  const exitTimerRef = useRef(null);
  const remainingRef = useRef(resolvedDuration);
  const startedAtRef = useRef(0);
  const isPausedRef = useRef(false);
  const messageRef = useRef(null);
  const subtextRef = useRef(null);

  const triggerDismiss = useCallback(() => {
    if (isExiting) return;
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setIsExiting(true);
    exitTimerRef.current = window.setTimeout(() => {
      onDismiss?.(id);
    }, 180);
  }, [id, isExiting, onDismiss]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      if (exitTimerRef.current) window.clearTimeout(exitTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    if (isPending || resolvedDuration <= 0) {
      remainingRef.current = 0;
      return;
    }

    remainingRef.current = resolvedDuration;
    if (!isPausedRef.current && !isExiting) {
      startedAtRef.current = Date.now();
      timerRef.current = window.setTimeout(triggerDismiss, resolvedDuration);
    }

    return () => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [
    id,
    variant,
    message,
    resolvedDuration,
    isPending,
    isExiting,
    triggerDismiss,
  ]);

  useEffect(() => {
    const checkOverflow = () => {
      const msgEl = messageRef.current;
      const subEl = subtextRef.current;
      const msgOverflow = msgEl
        ? msgEl.scrollHeight > msgEl.clientHeight + 1 ||
          msgEl.scrollWidth > msgEl.clientWidth + 1
        : false;
      const subOverflow = subEl
        ? subEl.scrollHeight > subEl.clientHeight + 1 ||
          subEl.scrollWidth > subEl.clientWidth + 1
        : false;
      setIsTruncated(msgOverflow || subOverflow);
    };

    checkOverflow();
  }, [message, subtext, variant]);

  const handleMouseEnter = () => {
    setIsHovered(true);
    if (isPending || resolvedDuration <= 0 || isExiting) return;
    isPausedRef.current = true;
    setIsPaused(true);
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const elapsed = Date.now() - startedAtRef.current;
    remainingRef.current = Math.max(0, remainingRef.current - elapsed);
  };

  const handleMouseLeave = () => {
    setIsHovered(false);
    if (isPending || resolvedDuration <= 0 || isExiting) return;
    isPausedRef.current = false;
    setIsPaused(false);
    const left = remainingRef.current;
    if (left <= 0) {
      triggerDismiss();
      return;
    }
    startedAtRef.current = Date.now();
    timerRef.current = window.setTimeout(triggerDismiss, left);
  };

  const showRetryButton =
    (variant === "retry" || typeof onRetry === "function") && !isPending;

  return (
    <div
      className="relative w-full"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      {/* Full-Message Hover Tooltip when clamped (> 2 lines) */}
      {isHovered && isTruncated && !isExiting && (
        <div
          role="tooltip"
          style={{
            backgroundColor: "#0f172a",
            color: "#f8fafc",
          }}
          className="absolute top-full right-0 mt-2 z-50 max-w-full rounded-[10px] px-3 py-2 text-xs leading-relaxed shadow-lg pointer-events-none wrap-break-word"
        >
          <p className="font-medium">{message}</p>
          {subtext && <p className="mt-0.5 text-slate-300">{subtext}</p>}
        </div>
      )}

      <div
        role={
          variant === "failed" || variant === "warning" ? "alert" : "status"
        }
        aria-live={variant === "failed" ? "assertive" : "polite"}
        style={{
          backgroundColor: style.bg,
          borderColor: style.border,
          boxShadow: style.shadow,
        }}
        className={`relative overflow-hidden rounded-xl border px-4 py-3.25 min-h-15 flex justify-between items-center gap-3 w-full transition-all duration-180 ${
          isExiting
            ? "opacity-0 translate-x-4 scale-[0.98]"
            : "animate-toast-enter"
        }`}
      >
        {/* Left Section: Icon Box + Text Block */}
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div
            style={{
              backgroundColor: style.iconBoxBg,
              borderColor: style.iconBoxBorder,
              color: style.iconColor,
            }}
            className="w-8 h-8 rounded-lg border flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            <Icon
              size={18}
              strokeWidth={2.4}
              className={isPending ? "animate-spin" : ""}
            />
          </div>

          <div className="min-w-0 flex-1">
            <p
              ref={messageRef}
              style={{ color: style.textColor }}
              className="text-sm font-medium leading-snug line-clamp-2 wrap-break-word"
            >
              {message}
            </p>
            {subtext && (
              <p
                ref={subtextRef}
                style={{ color: style.subtextColor }}
                className="text-xs opacity-85 mt-0.5 leading-snug line-clamp-2 wrap-break-word"
              >
                {subtext}
              </p>
            )}
          </div>
        </div>

        {/* Right Actions Section */}
        <div className="flex items-center gap-1.5 shrink-0">
          {showRetryButton && (
            <button
              type="button"
              onClick={() => onRetry?.(id)}
              onMouseEnter={() => setIsRetryHovered(true)}
              onMouseLeave={() => setIsRetryHovered(false)}
              style={{
                backgroundColor: isRetryHovered
                  ? style.retryHoverBg || "#ea580c"
                  : style.retryBg || "#f97316",
                color: style.retryText || "#ffffff",
              }}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.75 py-1.5 text-[12.5px] font-semibold active:scale-95 transition cursor-pointer"
            >
              <RotateCw size={13} strokeWidth={2.2} aria-hidden="true" />
              <span>Retry</span>
            </button>
          )}

          <button
            type="button"
            onClick={triggerDismiss}
            onMouseEnter={() => setIsCloseHovered(true)}
            onMouseLeave={() => setIsCloseHovered(false)}
            aria-label="Dismiss notification"
            style={{
              color: style.closeColor,
              backgroundColor: isCloseHovered
                ? style.closeHoverBg
                : "transparent",
            }}
            className="w-6.5 h-6.5 rounded-lg flex items-center justify-center opacity-70 hover:opacity-100 transition cursor-pointer"
          >
            <X size={16} strokeWidth={2.2} aria-hidden="true" />
          </button>
        </div>

        {/* Bottom Progress Bar */}
        {(isPending || resolvedDuration > 0) && (
          <div
            style={{ backgroundColor: style.trackBg }}
            className="absolute bottom-0 left-0 right-0 h-0.75 overflow-hidden"
            aria-hidden="true"
          >
            {isPending ? (
              <div
                style={{ backgroundColor: style.fillBg }}
                className="h-full w-[40%] rounded-full animate-toast-indeterminate"
              />
            ) : (
              <div
                key={`${id}-${variant}-${resolvedDuration}-${message}`}
                style={{
                  backgroundColor: style.fillBg,
                  animationName: "toast-progress",
                  animationDuration: `${resolvedDuration}ms`,
                  animationTimingFunction: "linear",
                  animationFillMode: "forwards",
                  animationPlayState: isPaused ? "paused" : "running",
                }}
                className="h-full"
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default Toast;
