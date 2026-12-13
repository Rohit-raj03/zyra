import React, { useState, useCallback, useEffect } from "react";
import { useDispatch } from "react-redux";
import { Modal } from "../../../shared/components/ui/Modal.jsx";
import { Button } from "../../../shared/components/ui/Button.jsx";
import { PasswordInput } from "../../../shared/components/ui/PasswordInput.jsx";
import { CheckCircle2, AlertCircle, Lock } from "lucide-react";
import { profileService } from "../services/profile.service.js";
import { evaluatePasswordRequirements } from "../utils/passwordValidation.js";
import { setCredentials } from "../../auth/store/authSlice.js";
import { broadcastAuthEvent } from "../../../shared/api/sessionEvents.js";
import { showToast } from "../../../shared/utils/toast.js";

/**
 * Feature Component: PasswordChangeModal
 * Layer: features/profile/components/
 * Responsibility: Modal dialog allowing users to securely update their account password with validation and strength checks.
 */
export const PasswordChangeModal = ({ isOpen, onClose, onPasswordUpdated }) => {
  const dispatch = useDispatch();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const {
    hasCurrentPassword,
    isMinLength,
    hasNumberOrSymbol,
    isMatching,
    isAllValid,
  } = evaluatePasswordRequirements({
    currentPassword,
    newPassword,
    confirmPassword,
  });

  useEffect(() => {
    if (!isOpen) {
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setError("");
      setIsSubmitting(false);
    }
  }, [isOpen]);

  const handleClose = useCallback(() => {
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setError("");
    onClose?.();
  }, [onClose]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    e.stopPropagation();

    if (!hasCurrentPassword) {
      setError("Please enter your current password");
      return;
    }
    if (!isMinLength || !hasNumberOrSymbol) {
      setError("New password does not meet security criteria");
      return;
    }
    if (!isMatching) {
      setError("Passwords do not match");
      return;
    }

    setError("");
    setIsSubmitting(true);
    try {
      const response = await profileService.changePassword({ currentPassword, newPassword });
      const accessToken = response?.accessToken || response?.token;
      if (accessToken) {
        // Password change bumps tokenVersion server-side; adopt the freshly
        // issued credentials so the next request is not rejected as revoked.
        dispatch(
          setCredentials({
            accessToken,
            user: response?.user,
          })
        );
      }
      // Let other open tabs re-hydrate so they don't keep a revoked token.
      broadcastAuthEvent("CREDENTIALS_UPDATED", {
        userId:
          response?.user?.id ||
          response?.user?._id ||
          undefined,
      });
      showToast.success("Password changed successfully.");
      setIsSubmitting(false);
      onPasswordUpdated?.();
      handleClose();
    } catch (err) {
      setIsSubmitting(false);
      setError(err.message || "Failed to change password. Please check your current password.");
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Update Password"
      maxWidth="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-2xl bg-rose-50 border border-rose-100 text-rose-600 text-xs font-medium flex items-center gap-2">
            <AlertCircle size={15} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Current Password */}
        <PasswordInput
          label="Current Password"
          name="currentPassword"
          value={currentPassword}
          onChange={(e) => {
            setCurrentPassword(e.target.value);
            if (error) setError("");
          }}
          placeholder="••••••••••••"
          icon={Lock}
          showPasswordToggle={true}
          autoComplete="current-password"
          data-autofocus="true"
        />

        {/* New Password */}
        <PasswordInput
          label="New Password"
          name="newPassword"
          value={newPassword}
          onChange={(e) => {
            setNewPassword(e.target.value);
            if (error) setError("");
          }}
          placeholder="••••••••••••"
          icon={Lock}
          showPasswordToggle={true}
          autoComplete="new-password"
        />

        {/* Confirm Password */}
        <PasswordInput
          label="Confirm New Password"
          name="confirmPassword"
          value={confirmPassword}
          onChange={(e) => {
            setConfirmPassword(e.target.value);
            if (error) setError("");
          }}
          placeholder="••••••••••••"
          icon={Lock}
          showPasswordToggle={true}
          autoComplete="new-password"
        />

        {/* Security Checklist */}
        <div
          aria-live="polite"
          className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 space-y-1.5 text-[11px] font-medium text-slate-500"
        >
          <div
            className={`flex items-center gap-2 transition-colors ${isMinLength ? "text-emerald-600 font-semibold" : "text-slate-500"}`}
          >
            <CheckCircle2
              size={13}
              className={`shrink-0 transition-colors ${isMinLength ? "text-emerald-500" : "text-slate-300"}`}
            />
            <span>At least 8 characters in length</span>
          </div>
          <div
            className={`flex items-center gap-2 transition-colors ${hasNumberOrSymbol ? "text-emerald-600 font-semibold" : "text-slate-500"}`}
          >
            <CheckCircle2
              size={13}
              className={`shrink-0 transition-colors ${
                hasNumberOrSymbol ? "text-emerald-500" : "text-slate-300"
              }`}
            />
            <span>Contains numbers or special characters</span>
          </div>
          <div
            className={`flex items-center gap-2 transition-colors ${
              isMatching
                ? "text-emerald-600 font-semibold"
                : confirmPassword.length > 0
                ? "text-rose-500 font-medium"
                : "text-slate-500"
            }`}
          >
            <CheckCircle2
              size={13}
              className={`shrink-0 transition-colors ${
                isMatching
                  ? "text-emerald-500"
                  : confirmPassword.length > 0
                  ? "text-rose-400"
                  : "text-slate-300"
              }`}
            />
            <span>Passwords match</span>
          </div>
        </div>

        {/* Modal Buttons */}
        <div className="flex justify-end gap-3 pt-3">
          <Button type="button" variant="secondary" onClick={handleClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={isSubmitting || !isAllValid}
            className="bg-primary hover:bg-primary-hover text-white"
          >
            {isSubmitting ? "Updating..." : "Save Password"}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export default PasswordChangeModal;
