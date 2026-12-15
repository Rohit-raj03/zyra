import React, { useState, useEffect } from "react";
import { AlertTriangle, Trash2 } from "lucide-react";
import { Modal } from "./Modal.jsx";
import { Button } from "./Button.jsx";

const MAX_REASON_LENGTH = 500;

/**
 * Shared UI Modal: DestructiveReasonModal
 * Layer: shared/components/ui/
 * Standardized confirmation modal requiring a validated reason before destructive deletion.
 */
export const DestructiveReasonModal = ({
  isOpen,
  onClose,
  onConfirm,
  title = "Delete Item?",
  subtitle = "Permanent and irreversible action",
  itemName = "this item",
  impactDescription = "This action cannot be undone.",
  placeholder = "Explain why this item needs to be deleted...",
  confirmLabel = "Delete",
  deletingLabel = "Deleting...",
  iconColorClass = "text-rose-600",
  isDeleting = false,
  apiError = "",
}) => {
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  const [localError, setLocalError] = useState("");

  useEffect(() => {
    if (isOpen) {
      setReason("");
      setTouched(false);
      setLocalError("");
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const trimmedReason = reason.trim();
  const isValid =
    trimmedReason.length > 0 && trimmedReason.length <= MAX_REASON_LENGTH;

  const validateReason = (value) => {
    const clean = value.trim();
    if (!clean) return "A reason for deletion is mandatory.";
    if (clean.length > MAX_REASON_LENGTH) {
      return `Reason cannot exceed ${MAX_REASON_LENGTH} characters.`;
    }
    return "";
  };

  const handleReasonChange = (e) => {
    const val = e.target.value;
    setReason(val);
    if (touched) {
      setLocalError(validateReason(val));
    }
  };

  const handleBlur = () => {
    setTouched(true);
    setLocalError(validateReason(reason));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setTouched(true);
    const err = validateReason(reason);
    if (err) {
      setLocalError(err);
      return;
    }
    setLocalError("");
    await onConfirm?.(trimmedReason);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="max-w-lg"
      title={title}
      subtitle={subtitle}
      headerClassName="bg-rose-50/40"
      bodyClassName="p-6 space-y-4.5"
      icon={
        <div
          className={`w-10 h-10 rounded-2xl bg-rose-100 ${iconColorClass} flex items-center justify-center shrink-0 shadow-2xs`}
        >
          <Trash2 size={20} />
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4.5">
        <div className="p-3.5 rounded-2xl bg-rose-50/70 border border-rose-100 text-xs text-rose-900 leading-relaxed flex items-start gap-2.5">
          <AlertTriangle size={17} className="text-rose-600 shrink-0 mt-0.5" />
          <div>
            You are about to delete{" "}
            <span className="font-bold text-slate-900">"{itemName}"</span>.{" "}
            {impactDescription}
          </div>
        </div>

        {apiError && (
          <div className="p-3 rounded-2xl bg-rose-100/80 border border-rose-300 text-xs font-semibold text-rose-900 animate-in fade-in">
            {apiError}
          </div>
        )}

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="deletion-reason"
              className="block text-xs font-bold uppercase tracking-wider text-slate-700"
            >
              Reason for deletion <span className="text-rose-500">*</span>
            </label>
            <span
              className={`text-[11px] font-semibold ${
                reason.length > MAX_REASON_LENGTH ? "text-rose-600" : "text-slate-400"
              }`}
            >
              {reason.length}/{MAX_REASON_LENGTH}
            </span>
          </div>

          <textarea
            id="deletion-reason"
            rows={4}
            maxLength={600}
            placeholder={placeholder}
            value={reason}
            onChange={handleReasonChange}
            onBlur={handleBlur}
            disabled={isDeleting}
            className={`w-full p-3.5 rounded-lg border text-xs bg-white text-slate-800 focus:outline-hidden focus:ring-2 transition-all resize-none shadow-2xs ${
              localError || (touched && !isValid)
                ? "border-rose-400 focus:ring-rose-200 bg-rose-50/20"
                : "border-slate-200 focus:border-primary focus:ring-primary/20"
            }`}
          />

          {(localError || (touched && !isValid)) && (
            <p className="text-[11px] text-rose-600 font-medium">
              {localError || "A valid reason for deletion is mandatory."}
            </p>
          )}
        </div>

        <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            className="px-5 py-2.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-100 hover:text-slate-800 transition-colors disabled:opacity-50 cursor-pointer"
          >
            Cancel
          </button>

          <Button
            type="submit"
            variant="danger"
            size="md"
            loading={isDeleting}
            disabled={!isValid || isDeleting}
            leftIcon={Trash2}
            className="rounded-xl"
          >
            {isDeleting ? deletingLabel : confirmLabel}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export default DestructiveReasonModal;
