import React, { useMemo, useState, useEffect } from "react";
import { Navigate, Outlet, Link } from "react-router-dom";
import { ShieldAlert, ArrowLeft } from "lucide-react";
import { useAuth } from "../../features/auth/hooks/useAuth.js";
import { authService } from "../../features/auth/services/auth.service.js";
import { ROUTES } from "../../shared/constants/routes.js";
import { isAbortError } from "../../features/dashboard/utils/requestCache.js";
import { BrandLoader } from "../../shared/components/ui/BrandLoader.jsx";

export const ProtectedRoute = ({ allowedRoles }) => {
  const { isAuthenticated, token, authChecked, user, updateProfile } = useAuth();
  // Keep showing the loader until the initial cookie-based session probe
  // finishes; never redirect while a silent refresh may still authenticate.
  const isCheckingAuth = authChecked === false;

  const [verifying, setVerifying] = useState(false);
  const [verifiedRole, setVerifiedRole] = useState(null);
  const [verificationFailed, setVerificationFailed] = useState(false);

  // Normalize allowedRoles to lowercase trimmed strings
  const normalizedAllowedRoles = useMemo(() => {
    if (
      !allowedRoles ||
      !Array.isArray(allowedRoles) ||
      allowedRoles.length === 0
    ) {
      return null;
    }
    return allowedRoles.map((r) => String(r).toLowerCase().trim());
  }, [allowedRoles]);

  const isRoleRestricted = Boolean(
    normalizedAllowedRoles && normalizedAllowedRoles.length > 0
  );

  useEffect(() => {
    let isMounted = true;
    const controller = new AbortController();

    if (!isRoleRestricted || !isAuthenticated || !token || isCheckingAuth) {
      setVerifying(false);
      return () => {
        isMounted = false;
        controller.abort();
      };
    }

    setVerifying(true);
    setVerificationFailed(false);

    authService
      .getCurrentUser({ signal: controller.signal })
      .then((res) => {
        if (!isMounted || controller.signal.aborted) return;
        const freshUser = res?.user || res?.data?.user;
        if (!freshUser || !freshUser.role) {
          setVerificationFailed(true);
          setVerifiedRole(null);
        } else {
          updateProfile(freshUser);
          setVerifiedRole(String(freshUser.role).toLowerCase().trim());
        }
      })
      .catch((err) => {
        if (!isMounted || isAbortError(err, controller.signal)) return;
        // Fail closed: never fall back to the client-cached role when live
        // verification against /auth/me fails (401, 403, or network error).
        setVerificationFailed(true);
        setVerifiedRole(null);
      })
      .finally(() => {
        if (isMounted && !controller.signal.aborted) {
          setVerifying(false);
        }
      });

    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [isRoleRestricted, isAuthenticated, token, isCheckingAuth, updateProfile]);

  // Wait for initial session hydration before deciding to redirect
  if (isCheckingAuth) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-surface-page">
        <BrandLoader />
      </div>
    );
  }

  // Not authenticated (or missing token) -> redirect to login
  if (!isAuthenticated || !token) {
    return <Navigate to={ROUTES.LOGIN} replace />;
  }

  // If route is role restricted, show loader while verifying against /auth/me
  if (isRoleRestricted && verifying) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-surface-page">
        <BrandLoader />
      </div>
    );
  }

  const effectiveRole = verifiedRole || "";

  // Role restricted and user does not have permission or verification failed -> fail closed
  if (
    isRoleRestricted &&
    (verificationFailed ||
      !verifiedRole ||
      !normalizedAllowedRoles.includes(verifiedRole))
  ) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-surface-page p-4">
        <div className="max-w-md w-full bg-surface-card rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_32px_-8px_rgba(15,23,42,0.06)] p-6 text-center space-y-4 animate-in fade-in zoom-in-95 duration-150">
          <div className="w-14 h-14 rounded-xl bg-amber-50 text-amber-600 border border-amber-200/70 flex items-center justify-center mx-auto shadow-xs">
            <ShieldAlert size={28} />
          </div>

          <div className="space-y-1.5">
            <span className="inline-block text-[10px] font-bold uppercase tracking-wider text-amber-700 bg-amber-100/70 px-2.5 py-0.5 rounded-full border border-amber-200">
              403 • Unauthorized
            </span>
            <h3 className="text-lg font-bold text-slate-900 pt-1">
              Access Restricted
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              You are signed in as{" "}
              <span className="font-semibold text-slate-800">
                {user?.name || user?.email || "User"}
              </span>{" "}
              with the role{" "}
              <span className="font-semibold text-slate-800 capitalize">
                "{effectiveRole || "Member"}"
              </span>
              . This section is restricted to{" "}
              <span className="font-semibold text-primary capitalize">
                {normalizedAllowedRoles.join(", ")}
              </span>{" "}
              accounts.
            </p>
          </div>

          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2">
            <Link
              to={ROUTES.DASHBOARD}
              className="t-surface-primary w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-lg text-white text-xs font-semibold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
            >
              <ArrowLeft size={14} />
              <span>Back to Dashboard</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <Outlet />;
};

export default ProtectedRoute;
