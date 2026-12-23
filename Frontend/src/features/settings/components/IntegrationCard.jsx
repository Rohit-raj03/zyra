import React from "react";
import { CheckCircle2, Link2, Unlink } from "lucide-react";
import { Badge } from "../../../shared/components/ui/Badge.jsx";
import { Button } from "../../../shared/components/ui/Button.jsx";
import { InlineAlert } from "../../../shared/components/ui/InlineAlert.jsx";

/**
 * Reusable Feature Component: IntegrationCard
 * Layer: features/settings/components/
 * Responsibility: Display a third-party integration provider with connect/disconnect,
 * loading, error, and coming-soon states.
 */
export const IntegrationCard = ({
  name,
  icon,
  description,
  connected = false,
  onConnect,
  onDisconnect,
  loading = false,
  error = "",
  disabled = false,
  comingSoon = false,
}) => {
  const isDisabled = disabled || comingSoon || loading;

  return (
    <div
      className={`p-4 sm:p-5 rounded-2xl border transition-colors space-y-3 ${
        comingSoon
          ? "border-slate-100 bg-slate-50/40 opacity-75"
          : "border-slate-100 bg-slate-50/50 hover:border-indigo-100"
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-white border border-slate-200/80 shadow-xs flex items-center justify-center shrink-0">
            {icon}
          </div>
          <div className="min-w-0">
            <div className="flex items-center flex-wrap gap-2">
              <h4 className="text-sm font-bold text-slate-900">{name}</h4>
              {comingSoon ? (
                <Badge variant="default" className="py-0.5 text-[11px]">
                  Coming soon
                </Badge>
              ) : (
                connected && (
                  <Badge variant="success" className="gap-1 py-0.5 text-[11px]">
                    <CheckCircle2 size={12} aria-hidden="true" />
                    <span>Connected</span>
                  </Badge>
                )
              )}
            </div>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              {description}
            </p>
          </div>
        </div>

        <div className="shrink-0 flex items-center gap-2 sm:pl-4">
          {comingSoon ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={true}
            >
              Coming soon
            </Button>
          ) : connected ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={loading}
              disabled={isDisabled}
              leftIcon={Unlink}
              onClick={onDisconnect}
              className="text-rose-600 border-rose-200 hover:bg-rose-50 hover:text-rose-700"
            >
              Disconnect
            </Button>
          ) : (
            <Button
              type="button"
              variant="primary"
              size="sm"
              loading={loading}
              disabled={isDisabled}
              leftIcon={Link2}
              onClick={onConnect}
            >
              Connect
            </Button>
          )}
        </div>
      </div>

      {error && <InlineAlert variant="error" message={error} />}
    </div>
  );
};

export default IntegrationCard;
