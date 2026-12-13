import React, { useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { Lock } from "lucide-react";
import { PasswordInput } from "../../shared/components/ui/PasswordInput.jsx";
import { Button } from "../../shared/components/ui/Button.jsx";
import { InlineAlert } from "../../shared/components/ui/InlineAlert.jsx";
import { AuthShell } from "../../shared/components/ui/AuthShell.jsx";
import { AuthBackLink } from "../../features/auth/components/AuthCardLayout.jsx";
import { AuthSuccessState } from "../../features/auth/components/AuthSuccessState.jsx";
import { PasswordRequirements } from "../../features/auth/components/PasswordRequirements.jsx";
import { authService } from "../../features/auth/services/auth.service.js";
import { validatePasswordPair } from "../../features/auth/validation/auth.schema.js";
import { ROUTES } from "../../shared/constants/routes.js";
import { BRAND } from "../../shared/constants/branding.js";

/**
 * Presentation Layer: ResetPasswordPage
 * Layer: pages/auth/
 * Responsibility: Allows user to reset password using token from reset link
 */
export const ResetPasswordPage = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get("token") || "";

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;

    if (!token.trim()) {
      setError("Reset token is missing from URL. Please request a new link.");
      return;
    }

    const pairErrors = validatePasswordPair({ password, confirmPassword });
    if (Object.keys(pairErrors).length > 0) {
      setFieldErrors(pairErrors);
      return;
    }

    setFieldErrors({});
    setError("");
    setLoading(true);

    try {
      await authService.resetPassword({
        token: token.trim(),
        newPassword: password,
      });
      setSuccess(true);
      // Strip the one-time reset token from the URL so a page refresh cannot
      // re-expose (and re-submit) an already-consumed token.
      navigate(ROUTES.RESET_PASSWORD, { replace: true });
    } catch (err) {
      setError(
        err.message || "Failed to reset password. Link may be expired."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Set New Password"
      subtitle={`Choose a strong, secure new password for your ${BRAND.COMPANY_NAME} account.`}
    >
      {success ? (
        <AuthSuccessState
          title="Password Reset Successfully!"
          description="Your password has been securely updated. You can now sign in with your new password."
          primaryLabel="Proceed to Login"
        />
      ) : !token ? (
        <div className="space-y-4">
          <InlineAlert
            variant="warning"
            message="No reset token found in this link. Please use the complete reset link from your email, or request a new one."
          />
          <AuthBackLink />
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
          <InlineAlert variant="error" message={error} />

          <PasswordInput
            label="New Password"
            name="password"
            autoComplete="new-password"
            placeholder="At least 8 characters"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (fieldErrors.password || error) {
                setFieldErrors((prev) => ({ ...prev, password: undefined }));
                setError("");
              }
            }}
            icon={Lock}
            showPasswordToggle={true}
            error={fieldErrors.password}
            disabled={loading}
          />
          <PasswordRequirements
            password={password}
            confirmPassword={confirmPassword}
            showMatch
          />

          <PasswordInput
            label="Confirm New Password"
            name="confirmPassword"
            autoComplete="new-password"
            placeholder="Repeat new password"
            value={confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              if (fieldErrors.confirmPassword || error) {
                setFieldErrors((prev) => ({
                  ...prev,
                  confirmPassword: undefined,
                }));
                setError("");
              }
            }}
            icon={Lock}
            showPasswordToggle={true}
            error={fieldErrors.confirmPassword}
            disabled={loading}
          />

          <div className="pt-1">
            <Button
              type="submit"
              disabled={loading}
              loading={loading}
              className="w-full"
            >
              {loading ? "Updating Password..." : "Reset Password"}
            </Button>
          </div>

          <AuthBackLink />
        </form>
      )}
    </AuthShell>
  );
};

export default ResetPasswordPage;
