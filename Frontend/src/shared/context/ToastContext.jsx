import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { ToastContainer } from "../components/ui/ToastContainer.jsx";

const ToastContext = createContext(null);

let toastBridge = null;

// eslint-disable-next-line react-refresh/only-export-components
export const getToastBridge = () => toastBridge;

export const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);
  const idCounterRef = useRef(0);

  const dismiss = useCallback((id) => {
    if (!id) {
      setToasts([]);
      return;
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const update = useCallback((id, updates = {}) => {
    if (!id) return;
    setToasts((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              ...updates,
              id,
            }
          : item
      )
    );
  }, []);

  const addToast = useCallback((variant, message, options = {}) => {
    idCounterRef.current += 1;
    const id = options.id || `toast-${Date.now()}-${idCounterRef.current}`;

    setToasts((prev) => {
      const nextItem = {
        id,
        variant,
        message,
        subtext: options.subtext,
        duration: options.duration,
        retryingMessage: options.retryingMessage,
        onRetry: options.onRetry,
      };
      const existingIdx = prev.findIndex((item) => item.id === id);
      if (existingIdx !== -1) {
        const copy = [...prev];
        copy[existingIdx] = nextItem;
        return copy;
      }
      return [...prev, nextItem];
    });

    return id;
  }, []);

  const handleRetry = useCallback(
    (id, item) => {
      const retryCallback = item?.onRetry;
      update(id, {
        variant: "pending",
        message: item?.retryingMessage || "Retrying...",
        subtext: undefined,
        onRetry: undefined,
      });
      if (typeof retryCallback === "function") {
        retryCallback(id);
      }
    },
    [update]
  );

  const toast = useMemo(
    () => ({
      success: (message, options) => addToast("success", message, options),
      failed: (message, options) => addToast("failed", message, options),
      pending: (message, options) => addToast("pending", message, options),
      warning: (message, options) => addToast("warning", message, options),
      retry: (message, options) => addToast("retry", message, options),
      update,
      dismiss,
    }),
    [addToast, update, dismiss]
  );

  const value = useMemo(
    () => ({
      toasts,
      toast,
      update,
      dismiss,
    }),
    [toasts, toast, update, dismiss]
  );

  useEffect(() => {
    toastBridge = toast;
    return () => {
      if (toastBridge === toast) {
        toastBridge = null;
      }
    };
  }, [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <ToastContainer
        toasts={toasts}
        onDismiss={dismiss}
        onRetry={handleRetry}
      />
    </ToastContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useToast = () => {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return ctx;
};

export default ToastContext;
