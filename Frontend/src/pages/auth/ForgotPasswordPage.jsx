import React, { useState } from "react";
import { Headphones } from "lucide-react";
import { ForgotPasswordForm } from "../../features/auth/components/ForgotPasswordForm.jsx";
import { AuthShell } from "../../shared/components/ui/AuthShell.jsx";
import { BRAND } from "../../shared/constants/branding.js";

/**
 * Presentation Layer: ForgotPasswordPage
 * Layer: pages/auth/
 * Responsibility: Centered authentication card for requesting password resets under CloudAgentra authentication branding.
 */
export const ForgotPasswordPage = () => {
  const [formStatus, setFormStatus] = useState("idle");
  const isSent = formStatus === "success";

  return (
    <AuthShell
      title={isSent ? "Check your email" : "Forgot your password?"}
      subtitle={
        isSent
          ? "If an account exists, we've sent a reset link. Check spam if needed."
          : "Enter your email to get a reset link."
      }
      footerExtra={
        <div className="text-center pt-4">
          <div className="flex items-center justify-center gap-1.5 text-xs text-slate-500">
            <Headphones
              size={13}
              className="text-slate-400 shrink-0"
              aria-hidden="true"
            />
            <span>Having trouble?</span>
            <a
              href={`mailto:${BRAND.SUPPORT_EMAIL}`}
              className="font-semibold text-primary hover:text-primary-hover hover:underline transition-colors rounded-sm focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
            >
              Contact {BRAND.COMPANY_NAME} Support
            </a>
          </div>
        </div>
      }
    >
      <ForgotPasswordForm onStatusChange={setFormStatus} />
    </AuthShell>
  );
};

export default ForgotPasswordPage;
