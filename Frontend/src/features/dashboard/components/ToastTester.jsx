import React from "react";
import { useToast } from "../../../shared/context/ToastContext.jsx";
import { Button } from "../../../shared/components/ui/Button.jsx";

/**
 * Temporary testing widget to preview all 5 Toast variants,
 * Retry -> Pending -> Success transition, and long-text hover tooltip.
 */
export const ToastTester = () => {
  const { toast } = useToast();

  const handlePendingDemo = () => {
    const id = toast.pending("Syncing workspace changes...");
    window.setTimeout(() => {
      toast.update(id, {
        variant: "success",
        message: "Workspace synced successfully.",
      });
    }, 2000);
  };

  const handleRetryDemo = () => {
    toast.retry("Weather service unavailable", {
      subtext: "Check your connection and try again.",
      retryingMessage: "Reconnecting to weather service...",
      onRetry: (id) => {
        window.setTimeout(() => {
          toast.update(id, {
            variant: "success",
            message: "Weather data restored.",
          });
        }, 1500);
      },
    });
  };

  const handleLongTextDemo = () => {
    toast.warning(
      "This is a very long notification message designed to wrap cleanly across two lines inside the compact toast container and reveal the full details inside a hover tooltip when you point your cursor over it."
    );
  };

  return (
    <div className="bg-surface-card rounded-xl border border-dashed border-primary/40 p-4 flex flex-wrap items-center justify-between gap-3">
      <div className="space-y-0.5">
        <p className="text-xs font-bold uppercase tracking-wider text-primary">
          Temporary Toast Tester
        </p>
        <p className="text-xs text-slate-500">
          Click any button to preview the 5 toast variants, hover-to-pause, and long-text tooltip.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant="primary"
          onClick={() => toast.success("Task assigned to Rohit Raj.")}
        >
          Success
        </Button>
        <Button
          size="sm"
          variant="danger"
          onClick={() => toast.failed("Invalid credentials or permission denied.")}
        >
          Failed
        </Button>
        <Button size="sm" variant="secondary" onClick={handlePendingDemo}>
          Pending → Success
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onClick={() =>
            toast.warning("Your session will expire in 5 minutes.")
          }
        >
          Warning
        </Button>
        <Button size="sm" variant="secondary" onClick={handleRetryDemo}>
          Retry
        </Button>
        <Button size="sm" variant="ghost" onClick={handleLongTextDemo}>
          Long Text (Hover)
        </Button>
        <Button size="sm" variant="ghost" onClick={() => toast.dismiss()}>
          Clear
        </Button>
      </div>
    </div>
  );
};

export default ToastTester;
