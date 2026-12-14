import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

/**
 * Shared Canonical UI Primitive: Modal
 * Layer: shared/components/ui/
 * Responsibility: Accessible dialog shell with backdrop, Escape key listener, body scroll lock,
 * responsive sizing, and ARIA dialog semantics.
 */
export const Modal = ({
  isOpen,
  onClose,
  title,
  subtitle,
  icon,
  children,
  maxWidth = "max-w-md",
  headerClassName = "",
  bodyClassName = "",
  customHeader = null,
  showHeader = true,
  ariaLabel,
}) => {
  const modalRef = useRef(null);
  const bodyRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const previouslyFocusedElementRef = useRef(null);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;

    previouslyFocusedElementRef.current = document.activeElement;
    document.body.style.overflow = "hidden";

    const focusableSelector =
      'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

    const getFocusableElements = (root = modalRef.current) => {
      if (!root) return [];
      return Array.from(root.querySelectorAll(focusableSelector)).filter(
        (el) => el.offsetParent !== null,
      );
    };

    // Only auto-focus once when modal opens; prefer form fields/body content over the header close button.
    const timer = setTimeout(() => {
      if (!modalRef.current) return;
      if (modalRef.current.contains(document.activeElement)) return;

      const explicitTarget = modalRef.current.querySelector("[data-autofocus]");
      if (explicitTarget && !explicitTarget.disabled) {
        explicitTarget.focus();
        return;
      }

      const bodyField = bodyRef.current?.querySelector(
        "input:not([disabled]), textarea:not([disabled]), select:not([disabled])",
      );
      if (bodyField) {
        bodyField.focus();
        return;
      }

      const bodyFocusable = getFocusableElements(bodyRef.current);
      if (bodyFocusable.length > 0) {
        bodyFocusable[0].focus();
        return;
      }

      const allFocusable = getFocusableElements(modalRef.current);
      if (allFocusable.length > 0) {
        allFocusable[0].focus();
      } else {
        modalRef.current.focus();
      }
    }, 50);

    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onCloseRef.current?.();
        return;
      }

      if (e.key === "Tab") {
        const focusable = getFocusableElements(modalRef.current);
        if (focusable.length === 0) {
          e.preventDefault();
          return;
        }

        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (e.shiftKey) {
          if (
            document.activeElement === first ||
            !modalRef.current.contains(document.activeElement)
          ) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (
            document.activeElement === last ||
            !modalRef.current.contains(document.activeElement)
          ) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      clearTimeout(timer);
      document.body.style.overflow = "unset";
      window.removeEventListener("keydown", handleKeyDown);
      if (
        previouslyFocusedElementRef.current &&
        typeof previouslyFocusedElementRef.current.focus === "function"
      ) {
        try {
          previouslyFocusedElementRef.current.focus();
        } catch {
          // ignore
        }
      }
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const hasCustomPadding = /\bp-\d+\b/.test(bodyClassName);
  const hasCustomOverflow = /\boverflow-\w+\b/.test(bodyClassName);

  const bodyWrapperClasses = [
    "flex-1 min-h-0",
    !hasCustomOverflow && "overflow-y-auto overscroll-contain",
    !hasCustomPadding && "p-4 sm:p-6",
    bodyClassName,
  ]
    .filter(Boolean)
    .join(" ");

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={
        ariaLabel || (typeof title === "string" ? title : "Modal Dialog")
      }
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 md:p-6 bg-slate-900/50 backdrop-blur-sm animate-in fade-in duration-150 overflow-y-auto"
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className={`bg-white w-full ${maxWidth} max-h-[92vh] sm:max-h-[85vh] flex flex-col rounded-3xl shadow-2xl border border-slate-100 overflow-hidden transform transition-all my-auto animate-in zoom-in-95 duration-150 focus:outline-none`}
      >
        {showHeader &&
          (customHeader || (
            <div
              className={`flex items-center justify-between px-6 py-4 border-b border-slate-100 shrink-0 bg-slate-50/60 ${headerClassName}`}
            >
              <div className="flex items-center gap-3 min-w-0">
                {icon && <div className="shrink-0">{icon}</div>}
                <div className="min-w-0">
                  {title && (
                    <h3 className="text-base font-bold text-slate-900 truncate">
                      {title}
                    </h3>
                  )}
                  {subtitle && (
                    <p className="text-xs text-slate-500 font-medium truncate">
                      {subtitle}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-100 transition-colors cursor-pointer shrink-0 ml-3"
                aria-label="Close dialog"
              >
                <X size={18} />
              </button>
            </div>
          ))}
        <div ref={bodyRef} className={bodyWrapperClasses}>
          {children}
        </div>
      </div>
    </div>
  );

  if (typeof document !== "undefined" && document.body) {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
};

export default Modal;
