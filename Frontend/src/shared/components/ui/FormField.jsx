import React, { forwardRef, useId } from "react";

/**
 * Shared UI Component: FormField
 * Layer: shared/components/ui/
 * Responsibility: Standardized text/email input field with accessible label,
 * left icon, optional right adornment, hint text, and rose error state.
 */
export const FormField = forwardRef(function FormField(
  {
    label,
    error,
    hint,
    id,
    name,
    type = "text",
    icon: Icon,
    rightElement = null,
    containerClassName = "",
    className = "",
    ...props
  },
  ref,
) {
  const generatedId = useId();
  const inputId = id || name || generatedId;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;

  return (
    <div className={`w-full ${containerClassName}`}>
      {label && (
        <label
          htmlFor={inputId}
          className="block text-xs font-semibold text-slate-700 mb-1.5"
        >
          {label}
        </label>
      )}

      <div className="relative flex items-center">
        {Icon && (
          <Icon
            size={16}
            aria-hidden="true"
            className="absolute left-3.5 text-slate-400 pointer-events-none"
          />
        )}

        <input
          ref={ref}
          id={inputId}
          name={name}
          type={type}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : hint ? hintId : undefined}
          className={[
            "w-full h-10 px-3.5 rounded-lg border text-sm text-slate-900 bg-white",
            "shadow-[inset_0_1.5px_2px_rgba(15,23,42,0.05)]",
            "placeholder:text-slate-400 transition-all duration-150",
            "focus-visible:outline-none focus-visible:ring-3",
            "disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed",
            Icon && "pl-10",
            rightElement && "pr-10",
            error
              ? "border-rose-300 focus-visible:border-rose-400 focus-visible:ring-rose-500/20"
              : "border-slate-200/80 hover:border-border-highlight focus-visible:border-primary focus-visible:ring-primary/30",
            className,
          ]
            .filter(Boolean)
            .join(" ")}
          {...props}
        />

        {rightElement && (
          <div className="absolute right-3 flex items-center text-slate-400">
            {rightElement}
          </div>
        )}
      </div>

      {error ? (
        <p id={errorId} className="mt-1.5 text-xs font-medium text-rose-600">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="mt-1.5 text-xs text-slate-500">
          {hint}
        </p>
      ) : null}
    </div>
  );
});

export default FormField;
