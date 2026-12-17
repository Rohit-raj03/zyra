import React from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { AuthShell } from "../../../shared/components/ui/AuthShell.jsx";
import { ROUTES } from "../../../shared/constants/routes.js";

/**
 * Backward-compatible AuthCardLayout alias & auth sub-primitives.
 */
export { AuthShell, AuthShell as AuthCardLayout };

/**
 * Shared horizontal rule divider for Auth forms.
 */
export const AuthDivider = ({ label = "Or" }) => (
  <div className="flex items-center gap-3 py-1">
    <div className="h-px flex-1 bg-slate-200" />
    <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
      {label}
    </span>
    <div className="h-px flex-1 bg-slate-200" />
  </div>
);

/**
 * Shared "Back to Login" navigation link for recovery/reset flows.
 */
export const AuthBackLink = ({ to = ROUTES.LOGIN, label = "Back to Login" }) => (
  <div className="pt-1.5 flex items-center justify-center">
    <Link
      to={to}
      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-primary transition-colors py-1 px-2 rounded-lg group focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
    >
      <ArrowLeft
        size={14}
        aria-hidden="true"
        className="group-hover:-translate-x-0.5 transition-transform"
      />
      <span>{label}</span>
    </Link>
  </div>
);

export default AuthShell;
