import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, CheckCircle2, Mail, RefreshCw, Send } from "lucide-react";
import { FormField } from "../../../shared/components/ui/FormField.jsx";
import { Button } from "../../../shared/components/ui/Button.jsx";
import { InlineAlert } from "../../../shared/components/ui/InlineAlert.jsx";
import { AuthBackLink } from "./AuthCardLayout.jsx";
import { authService } from "../services/auth.service.js";
import { validateEmailValue } from "../validation/auth.schema.js";
import { ROUTES } from "../../../shared/constants/routes.js";

/**
 * Feature Component: ForgotPasswordForm
 * Layer: features/auth/components/
 * Responsibility: Complete stateful form handling password reset requests, client validation,
 * loading spinner, security-safe success response, and error retry.
 */
export const ForgotPasswordForm = ({ onStatusChange }) => {
  const [email, setEmail] = useState("");
  const [validationError, setValidationError] = useState("");
  const [status, setStatus] = useState("idle"); // 'idle' | 'loading' | 'success' | 'error'
  const [errorMessage, setErrorMessage] = useState("");
  const [resendTimer, setResendTimer] = useState(0);

  useEffect(() => {
    onStatusChange?.(status);
  }, [status, onStatusChange]);

  // Countdown timer for resend
  useEffect(() => {
    let interval = null;
    if (resendTimer > 0) {
      interval = setInterval(() => {
        setResendTimer((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [resendTimer]);

  const validate = () => {
    const emailErr = validateEmailValue(email);
    setValidationError(emailErr);
    return !emailErr;
  };

  const handleSend = async (e) => {
    e?.preventDefault();
    if (status === "loading" || !validate()) return;

    setStatus("loading");
    setErrorMessage("");

    try {
      await authService.requestPasswordReset(email.trim());
      setStatus("success");
      setResendTimer(60);
    } catch (err) {
      setStatus("error");
      setErrorMessage(
        err.message ||
          "Unable to connect to the reset service. Please try again."
      );
    }
  };

  const handleResend = async () => {
    if (resendTimer > 0 || status === "loading") return;
    setStatus("loading");
    try {
      await authService.requestPasswordReset(email.trim());
      setStatus("success");
      setResendTimer(60);
    } catch (err) {
      setStatus("error");
      setErrorMessage(
        err.message ||
          "Failed to resend reset link. Please check your network and retry."
      );
    }
  };

  const handleResetToIdle = () => {
    setStatus("idle");
    setErrorMessage("");
    setValidationError("");
  };

  if (status === "success") {
    return (
      <div className="space-y-4 text-center animate-in fade-in duration-200">
        {!onStatusChange && (
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-slate-900 tracking-tight">
              Check your email
            </h2>
            <p className="text-sm text-slate-500 leading-relaxed">
              If an account exists, we&apos;ve sent a reset link. Check spam if needed.
            </p>
          </div>
        )}

        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/70 text-xs font-medium">
          <CheckCircle2 size={14} className="shrink-0" aria-hidden="true" />
          <span>Request sent</span>
        </div>

        <Link
          to={ROUTES.LOGIN}
          className="t-surface-primary w-full h-10 px-4 rounded-lg inline-flex items-center justify-center gap-2 text-white text-sm font-medium tracking-[-0.01em] transition-all duration-150 ease-out active:scale-[0.985] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
        >
          <ArrowLeft size={15} />
          <span>Back to Login</span>
        </Link>

        <div className="flex items-center justify-center gap-2 text-xs text-slate-500">
          {resendTimer > 0 ? (
            <span>
              Resend in{" "}
              <span className="font-semibold text-slate-700 tabular-nums">
                {resendTimer}s
              </span>
            </span>
          ) : (
            <button
              type="button"
              onClick={handleResend}
              className="font-semibold text-primary hover:text-primary-hover hover:underline transition-colors inline-flex items-center gap-1 cursor-pointer rounded-sm focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
            >
              <RefreshCw size={12} />
              <span>Resend</span>
            </button>
          )}
          <span className="text-slate-300" aria-hidden="true">
            •
          </span>
          <button
            type="button"
            onClick={handleResetToIdle}
            className="font-medium text-slate-500 hover:text-slate-700 hover:underline transition-colors cursor-pointer rounded-sm focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
          >
            Use another email
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSend} className="space-y-3.5 text-left" noValidate>
      {status === "error" && (
        <InlineAlert
          variant="error"
          message={errorMessage}
          className="animate-in fade-in duration-150"
          action={
            <Button
              type="button"
              variant="secondary"
              size="sm"
              leftIcon={RefreshCw}
              onClick={handleSend}
            >
              Try Again
            </Button>
          }
        />
      )}

      <FormField
        id="forgot-email"
        name="email"
        type="email"
        autoComplete="email"
        label="Email Address"
        disabled={status === "loading"}
        placeholder="alex@cloudagentra.com"
        value={email}
        onChange={(e) => {
          setEmail(e.target.value);
          if (validationError) setValidationError("");
          if (status === "error") setStatus("idle");
        }}
        icon={Mail}
        error={validationError}
      />

      <div className="pt-1">
        <Button
          type="submit"
          disabled={status === "loading"}
          loading={status === "loading"}
          leftIcon={Send}
          className="w-full"
        >
          {status === "loading" ? "Sending Reset Link..." : "Send Reset Link"}
        </Button>
      </div>

      <AuthBackLink />
    </form>
  );
};
