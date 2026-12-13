import React from "react";
import { Check, Circle } from "lucide-react";
import { MIN_PASSWORD_LENGTH } from "../validation/auth.schema.js";

const HAS_NUMBER_OR_SYMBOL = /(?:\d|[^A-Za-z0-9\s])/;

/**
 * Shared Presentation Component: PasswordRequirements
 * Live, accessible checklist shown under password fields so users understand
 * the requirements before submitting (mirrors the Change Password modal).
 */
export const PasswordRequirements = ({
  password = "",
  confirmPassword,
  showMatch = false,
}) => {
  const checks = [
    {
      id: "length",
      label: `At least ${MIN_PASSWORD_LENGTH} characters`,
      met: password.length >= MIN_PASSWORD_LENGTH,
    },
    {
      id: "number",
      label: "Contains a number or symbol",
      met: HAS_NUMBER_OR_SYMBOL.test(password || ""),
    },
  ];

  if (showMatch) {
    checks.push({
      id: "match",
      label: "Passwords match",
      met: Boolean(password) && password === confirmPassword,
      isMismatch: Boolean(confirmPassword) && password !== confirmPassword,
    });
  }

  return (
    <ul
      aria-live="polite"
      className="mt-2 space-y-1 text-[11px] font-medium text-slate-500"
    >
      {checks.map((check) => {
        const toneClass = check.met
          ? "text-emerald-600"
          : check.isMismatch
            ? "text-rose-500"
            : "text-slate-500";
        const Icon = check.met ? Check : Circle;
        return (
          <li key={check.id} className={`flex items-center gap-1.5 ${toneClass}`}>
            <Icon
              size={12}
              aria-hidden="true"
              className={
                check.met
                  ? "text-emerald-500 shrink-0"
                  : check.isMismatch
                    ? "text-rose-400 shrink-0"
                    : "text-slate-300 shrink-0"
              }
            />
            <span>{check.label}</span>
          </li>
        );
      })}
    </ul>
  );
};

export default PasswordRequirements;
