import React, { forwardRef } from "react";
import { Loader2 } from "lucide-react";

/**
- Shared Tactile Button Component ("t-surface" Soft 3D Aesthetic)
- Preserves default tactile variants and sizes, while allowing custom `className`
- overrides (radius, padding, typography, custom backgrounds) without collisions.
 */
const renderButtonIcon = (IconOrNode) => {
  if (!IconOrNode) return null;
  if (React.isValidElement(IconOrNode)) return IconOrNode;
  const Icon = IconOrNode;
  return <Icon className="h-4 w-4 shrink-0 opacity-90" aria-hidden="true" />;
};

export const Button = forwardRef(function Button(
  {
    children,
    variant = "primary",
    size = "md",
    className = "",
    disabled = false,
    loading = false,
    leftIcon,
    rightIcon,
    onClick,
    type = "button",
    ...props
  },
  ref,
) {
  const custom = className || "";
  const isDisabled = disabled || loading;

  // Detect if caller provided non-variant-prefixed custom overrides in className
  const customTokens = custom
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((token) => token.replace(/^!|!$/g, ""));

  const hasCustomRadius = customTokens.some((token) =>
    /^rounded(?:-[^\s[\]]+|-\[[^\]]+\])?$/.test(token),
  );
  const hasCustomPadding = customTokens.some((token) =>
    /^(?:p|px|py|ps|pe|pt|pr|pb|pl)-(?:[^\s[\]]+|\[[^\]]+\])$/.test(token),
  );
  const hasCustomHeight = customTokens.some((token) =>
    /^h-(?:\d+(?:\.\d+|\/\d+)?|px|auto|full|screen|[dsl]vh|fit|min|max|\[[^\]]+\])$/.test(
      token,
    ),
  );
  const hasCustomWidth = customTokens.some((token) =>
    /^w-(?:\d+(?:\.\d+|\/\d+)?|px|auto|full|screen|[dsl]vw|fit|min|max|\[[^\]]+\])$/.test(
      token,
    ),
  );
  const hasCustomTextSize = customTokens.some((token) =>
    /^text-(?:xs|sm|base|lg|xl|[2-9]xl|\[\d[^\]]*\])$/.test(token),
  );
  const hasCustomFontWeight = customTokens.some((token) =>
    /^font-(?:thin|extralight|light|normal|medium|semibold|bold|extrabold|black)$/.test(
      token,
    ),
  );
  const bgTokens = customTokens.filter((token) => /^bg-[^\s]+$/.test(token));
  const hasNonPrimaryCustomBg = bgTokens.some(
    (token) => token !== "bg-primary" && !token.startsWith("bg-primary-"),
  );

  // Base classes: tactile micro-interactions, crisp focus ring, and restrained geometry
  const baseClasses = [
    "inline-flex items-center justify-center select-none",
    "transition-all duration-150 ease-out",
    "tracking-[-0.01em]",
    "focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30",
    "enabled:active:scale-[0.985]",
    "disabled:opacity-55 disabled:cursor-not-allowed",
    "cursor-pointer",
    !hasCustomFontWeight && "font-medium",
    !hasCustomRadius && "rounded-lg",
  ]
    .filter(Boolean)
    .join(" ");

  const variants = {
    primary: !hasNonPrimaryCustomBg
      ? "t-surface-primary text-white"
      : "text-white",
    secondary: "t-surface-neutral text-slate-700 dark:text-slate-200",
    subtle: [
      "bg-primary-light text-primary-hover border border-primary-subtle bg-clip-padding",
      "shadow-[inset_0_1px_0_#ffffff,inset_0_-1px_2px_rgba(63,150,253,0.1)]",
      "enabled:hover:bg-primary-subtle",
      "dark:bg-primary/15 dark:text-[#93c5fd] dark:border-primary/30",
      "dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),inset_0_-1px_2px_rgba(0,0,0,0.25)]",
      "dark:enabled:hover:bg-primary/25",
    ].join(" "),
    danger: "t-surface-danger text-white focus-visible:ring-rose-500/30",
    ghost: [
      "border border-transparent bg-transparent text-slate-600",
      "enabled:hover:bg-slate-100/80 enabled:hover:text-slate-900",
      "dark:text-slate-300 dark:enabled:hover:bg-white/[0.06] dark:enabled:hover:text-white",
    ].join(" "),
  };

  const sizes = {
    sm: [
      "gap-1.5",
      !hasCustomHeight && !hasCustomPadding && "h-8",
      !hasCustomPadding && "px-3",
      !hasCustomRadius && "rounded-lg",
      !hasCustomTextSize && "text-xs",
    ]
      .filter(Boolean)
      .join(" "),
    md: [
      "gap-2",
      !hasCustomHeight && !hasCustomPadding && "h-10",
      !hasCustomPadding && "px-4",
      !hasCustomRadius && "rounded-lg",
      !hasCustomTextSize && "text-sm",
    ]
      .filter(Boolean)
      .join(" "),
    lg: [
      "gap-2",
      !hasCustomHeight && !hasCustomPadding && "h-11",
      !hasCustomPadding && "px-5",
      !hasCustomRadius && "rounded-lg",
      !hasCustomTextSize && "text-base",
    ]
      .filter(Boolean)
      .join(" "),
    icon: [
      !hasCustomWidth && "w-9",
      !hasCustomHeight && "h-9",
      !hasCustomPadding && "p-0",
      !hasCustomRadius && "rounded-lg",
    ]
      .filter(Boolean)
      .join(" "),
  };

  const appliedVariant = variants[variant] || variants.primary;
  const appliedSize = sizes[size] || sizes.md;

  const finalClassName = [baseClasses, appliedVariant, appliedSize, custom]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      onClick={onClick}
      className={finalClassName}
      {...props}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
      ) : (
        renderButtonIcon(leftIcon)
      )}
      {children}
      {!loading && renderButtonIcon(rightIcon)}
    </button>
  );
});

export default Button;
