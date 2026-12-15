import React from "react";
import { Toast } from "./Toast.jsx";

export const ToastContainer = ({ toasts = [], onDismiss, onRetry }) => {
  if (!Array.isArray(toasts) || toasts.length === 0) {
    return null;
  }

  const newLocal = "Notifications";
  return (
    <div
      aria-label={newLocal}
      className="fixed top-21 right-5 z-50 flex flex-col gap-3 max-w-95 w-[calc(100vw-2.5rem)] sm:w-full pointer-events-none"
    >
      {toasts.map((item) => (
        <div key={item.id} className="pointer-events-auto w-full">
          <Toast
            {...item}
            onDismiss={onDismiss}
            onRetry={item.onRetry ? () => onRetry(item.id, item) : undefined}
          />
        </div>
      ))}
    </div>
  );
};

export default ToastContainer;
