import React from "react";
import { Link, useLocation } from "react-router-dom";
import { ShieldCheck } from "lucide-react";
import { BRAND } from "../../constants/branding.js";
import { ROUTES } from "../../constants/routes.js";

/**
 * Shared UI Component: AuthShell
 * Layer: shared/components/ui/
 * Responsibility: Unified centered authentication card shell with CloudAgentra
 * brand header, optional footer slot, and bottom attribution.
 *
 * Geometry mirrors the production AuthCardLayout exactly: card radius, shadow,
 * title scale, header margins, and footer spacing all match the deployed build.
 */
export const AuthShell = ({
  title,
  subtitle,
  children,
  footerExtra = null,
  showSecurityNote = false,
}) => {
  const currentYear = new Date().getFullYear();
  const location = useLocation();
  const isOnLogin = location.pathname === ROUTES.LOGIN;

  const logoImage = (
    <img
      src={BRAND.AUTH_LOGO_PATH}
      alt={BRAND.COMPANY_NAME}
      className="w-12 h-12 sm:w-14 sm:h-14 object-contain shrink-0 mx-auto drop-shadow-sm transition-transform duration-150"
    />
  );

  return (
    <div className="min-h-screen bg-surface-page flex flex-col items-center justify-center px-4 py-8 sm:p-6">
      <div className="w-full max-w-md bg-surface-card p-6 sm:p-8 rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_32px_-8px_rgba(15,23,42,0.06)]">
        <div className="text-center mb-6">
          {isOnLogin ? (
            <div className="inline-block rounded-lg">{logoImage}</div>
          ) : (
            <Link
              to={ROUTES.LOGIN}
              className="inline-block group focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30 rounded-lg"
            >
              <img
                src={BRAND.AUTH_LOGO_PATH}
                alt={BRAND.COMPANY_NAME}
                className="w-12 h-12 sm:w-14 sm:h-14 object-contain shrink-0 mx-auto drop-shadow-sm group-hover:scale-105 transition-transform duration-150"
              />
            </Link>
          )}
          <p className="text-[11px] font-bold uppercase tracking-widest text-primary mb-1">
            {BRAND.COMPANY_NAME}
          </p>
          <h1 className="text-[1.375rem] sm:text-2xl font-bold text-slate-900 tracking-tight leading-tight">
            {title}
          </h1>
          {subtitle && (
            <p className="text-sm text-slate-500 mt-1.5 leading-relaxed">
              {subtitle}
            </p>
          )}
        </div>

        {children}
      </div>

      {footerExtra}

      <div className="w-full max-w-md text-center pt-4 space-y-1.5">
        <p className="text-xs text-slate-500 font-medium">
          Powered by{" "}
          <a
            href={BRAND.COMPANY_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="font-bold text-slate-700 hover:text-primary transition-colors rounded-sm focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
          >
            {BRAND.COMPANY_NAME}
          </a>
        </p>
        {showSecurityNote && (
          <p className="text-[11px] text-slate-400 flex items-center justify-center gap-1">
            <ShieldCheck
              size={12}
              className="text-slate-400 shrink-0"
              aria-hidden="true"
            />
            <span>Encrypted with 256-bit SSL for account protection</span>
          </p>
        )}
        <p className="text-[10px] text-slate-400">
          &copy; {currentYear} {BRAND.COPYRIGHT_OWNER}. All rights reserved.
        </p>
      </div>
    </div>
  );
};

export default AuthShell;
