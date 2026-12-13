import React, { useState, useEffect, useCallback } from "react";
import { useSearchParams, useNavigate, Link } from "react-router-dom";
import { useDispatch } from "react-redux";
import {
  Lock,
  Mail,
  User,
  AlertCircle,
  Loader2,
  ArrowRight,
  Briefcase,
} from "lucide-react";
import { invitationService } from "../../features/team/services/invitationService.js";
import { FormField } from "../../shared/components/ui/FormField.jsx";
import { PasswordInput } from "../../shared/components/ui/PasswordInput.jsx";
import { Button } from "../../shared/components/ui/Button.jsx";
import { showToast } from "../../shared/utils/toast.js";
import { ROUTES } from "../../shared/constants/routes.js";
import { GoogleLoginButton } from "../../features/auth/components/GoogleLoginButton.jsx";
import { AuthShell } from "../../shared/components/ui/AuthShell.jsx";
import { AuthDivider } from "../../features/auth/components/AuthCardLayout.jsx";
import { PasswordRequirements } from "../../features/auth/components/PasswordRequirements.jsx";
import { loginSuccess } from "../../features/auth/store/authSlice.js";
import { validatePasswordPair } from "../../features/auth/validation/auth.schema.js";
import { broadcastAuthEvent } from "../../shared/api/sessionEvents.js";
import { BRAND } from "../../shared/constants/branding.js";
import { env } from "../../config/env.js";

/**
 * Presentation Layer: AcceptInvitationPage
 * Layer: pages/auth/
 * Public ingress page for newly invited employees to verify invitation token, create password, and activate account.
 */
export const AcceptInvitationPage = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const token = searchParams.get("token") || "";

  const [verifying, setVerifying] = useState(true);
  const [invitationData, setInvitationData] = useState(null);
  const [verificationError, setVerificationError] = useState("");

  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formErrors, setFormErrors] = useState({});

  useEffect(() => {
    let isMounted = true;

    const verify = async () => {
      if (!token || !token.trim()) {
        setVerificationError(
          "No invitation token provided. Please use the complete link from your invitation email."
        );
        setVerifying(false);
        return;
      }

      try {
        const res = await invitationService.verifyToken(token.trim());
        if (isMounted) {
          const data = res?.data?.data || res?.data?.invitation || res?.data;
          setInvitationData(data);
          setName(data?.name || "");
          setVerifying(false);
        }
      } catch (err) {
        if (isMounted) {
          const msg =
            err?.data?.message ||
            err?.response?.data?.message ||
            err?.message ||
            "This invitation link is invalid, expired, or has already been accepted.";
          setVerificationError(msg);
          setVerifying(false);
        }
      }
    };

    verify();

    return () => {
      isMounted = false;
    };
  }, [token]);

  const validate = () => {
    const errs = validatePasswordPair({ password, confirmPassword });
    setFormErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleAcceptSuccess = useCallback(
    (res, successMsg) => {
      const authPayload = res?.accessToken || res?.token ? res : res?.data;
      if (authPayload?.accessToken || authPayload?.token) {
        dispatch(loginSuccess(authPayload));
        broadcastAuthEvent("LOGIN", {
          userId: authPayload?.user?.id || authPayload?.user?._id || null,
        });
        showToast.success(successMsg);
        navigate(ROUTES.DASHBOARD, { replace: true });
      } else {
        showToast.success(
          "Account activated successfully! Please sign in with your password."
        );
        navigate(ROUTES.LOGIN, {
          replace: true,
          state: { email: invitationData?.email, accepted: true },
        });
      }
    },
    [dispatch, invitationData?.email, navigate]
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting || !validate()) return;

    setSubmitting(true);
    try {
      const res = await invitationService.acceptInvitation({
        token: token.trim(),
        password,
        name: name.trim() || invitationData?.name,
      });

      handleAcceptSuccess(
        res,
        "Account activated successfully! Welcome to your team."
      );
    } catch (err) {
      const msg =
        err?.data?.message ||
        err?.response?.data?.message ||
        err?.message ||
        "Failed to activate account. The invitation may have expired.";
      showToast.error(msg);
      const status = err?.status ?? err?.response?.status;
      if (status === 400 || status === 404) {
        setVerificationError(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSuccess = useCallback(
    async (credential) => {
      if (submitting) return;
      setSubmitting(true);
      try {
        const res = await invitationService.acceptInvitation({
          token: token.trim(),
          credential,
        });

        handleAcceptSuccess(
          res,
          "Invitation accepted via Google! Welcome to your team."
        );
      } catch (err) {
        const msg =
          err?.data?.message ||
          err?.response?.data?.message ||
          err?.message ||
          "Failed to activate account with Google.";
        showToast.error(msg);
        const status = err?.status ?? err?.response?.status;
        if (status === 400 || status === 404) {
          setVerificationError(msg);
        }
      } finally {
        setSubmitting(false);
      }
    },
    [submitting, token, handleAcceptSuccess]
  );

  const handleGoogleError = useCallback((err) => {
    showToast.error(err?.message || "Unable to initialize Google Sign In.");
  }, []);

  return (
    <AuthShell
      title="Accept Invitation"
      subtitle={`Complete your onboarding & join your ${BRAND.PRODUCT_NAME} workspace by ${BRAND.COMPANY_NAME}`}
      showSecurityNote={true}
    >
      {/* State 1: Verifying Token */}
      {verifying && (
        <div className="py-10 text-center space-y-3">
          <Loader2 size={36} className="animate-spin text-primary mx-auto" />
          <h3 className="text-base font-semibold text-slate-800">
            Verifying your invitation...
          </h3>
          <p className="text-xs text-slate-400">
            Please wait while we validate your secure token.
          </p>
        </div>
      )}

      {/* State 2: Verification Error */}
      {!verifying && verificationError && (
        <div className="py-4 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-rose-50 text-rose-600 border border-rose-200/80 flex items-center justify-center mx-auto">
            <AlertCircle size={24} />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-slate-900">
              Invitation Unavailable
            </h3>
            <p className="text-sm text-slate-500 leading-relaxed">
              {verificationError}
            </p>
          </div>
          <div className="pt-2">
            <Link
              to={ROUTES.LOGIN}
              className="t-surface-neutral w-full h-10 px-4 rounded-lg inline-flex items-center justify-center text-sm font-medium text-slate-700 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
            >
              Return to Login
            </Link>
          </div>
        </div>
      )}

      {/* State 3: Valid Token -> Acceptance Form */}
      {!verifying && !verificationError && invitationData && (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="bg-slate-50/80 rounded-xl p-4 border border-slate-200/70 space-y-2.5">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200/60">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Invited Role
              </span>
              <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-primary-light text-primary-hover capitalize">
                {invitationData.role}
              </span>
            </div>
            <div className="text-xs space-y-1 text-slate-600">
              <div className="flex items-center gap-1.5 font-medium text-slate-800">
                <User size={13} className="text-slate-400" />
                <span>{invitationData.name}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Mail size={13} className="text-slate-400" />
                <span>{invitationData.email}</span>
              </div>
              {invitationData.jobTitle && (
                <div className="flex items-center gap-1.5">
                  <Briefcase size={13} className="text-slate-400" />
                  <span>{invitationData.jobTitle}</span>
                  {invitationData.jobProfile && (
                    <span>({invitationData.jobProfile})</span>
                  )}
                  {invitationData.department && (
                    <span>• {invitationData.department}</span>
                  )}
                </div>
              )}
            </div>
          </div>

          {env.GOOGLE_CLIENT_ID && (
            <div className="space-y-3 pt-1">
              <GoogleLoginButton
                text="continue_with"
                disabled={submitting}
                onSuccess={handleGoogleSuccess}
                onError={handleGoogleError}
              />

              <AuthDivider label="Or set a password" />
            </div>
          )}

          <FormField
            label="Full Name"
            name="name"
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            icon={User}
            required
            disabled={submitting}
          />

          <FormField
            label="Email Address"
            type="email"
            name="email"
            value={invitationData.email}
            icon={Mail}
            disabled
            containerClassName="opacity-80"
          />

          <PasswordInput
            label="Create Password"
            name="password"
            autoComplete="new-password"
            placeholder="At least 8 characters"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (formErrors.password) {
                setFormErrors((prev) => ({ ...prev, password: undefined }));
              }
            }}
            error={formErrors.password}
            icon={Lock}
            required
            disabled={submitting}
          />
          <PasswordRequirements
            password={password}
            confirmPassword={confirmPassword}
            showMatch
          />

          <PasswordInput
            label="Confirm Password"
            name="confirmPassword"
            autoComplete="new-password"
            placeholder="Repeat your password"
            value={confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              if (formErrors.confirmPassword) {
                setFormErrors((prev) => ({
                  ...prev,
                  confirmPassword: undefined,
                }));
              }
            }}
            error={formErrors.confirmPassword}
            icon={Lock}
            required
            disabled={submitting}
          />

          <div className="pt-1">
            <Button
              type="submit"
              variant="primary"
              loading={submitting}
              disabled={submitting}
              rightIcon={!submitting ? ArrowRight : undefined}
              className="w-full font-semibold"
            >
              {submitting ? "Activating Account..." : "Accept Invitation & Join"}
            </Button>
          </div>

          <p className="text-center text-xs text-slate-500 pt-1">
            Already have an account?{" "}
            <Link
              to={ROUTES.LOGIN}
              className="font-semibold text-primary hover:text-primary-hover hover:underline rounded-sm focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
            >
              Log in
            </Link>
          </p>
        </form>
      )}
    </AuthShell>
  );
};

export default AcceptInvitationPage;
