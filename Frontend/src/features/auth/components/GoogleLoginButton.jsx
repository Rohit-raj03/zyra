import React, { useEffect, useRef, useState } from "react";
import { env } from "../../../config/env.js";

let isGoogleInitialized = false;
let activeCallback = null;

const BUTTON_LABELS = {
  signin_with: "Sign in with Google",
  signup_with: "Sign up with Google",
  continue_with: "Continue with Google",
};

export const GoogleLoginButton = ({
  onSuccess,
  onError,
  disabled = false,
  text = "continue_with",
  borderRadius = "rounded-lg",
  className = "",
}) => {
  const containerRef = useRef(null);
  const buttonRef = useRef(null);
  const renderedWidthRef = useRef(0);
  const [isReady, setIsReady] = useState(false);

  const callbacksRef = useRef({ onSuccess, onError });
  callbacksRef.current = { onSuccess, onError };

  const hasClientId = Boolean(env.GOOGLE_CLIENT_ID);

  useEffect(() => {
    if (!hasClientId) return;

    let checkInterval = null;
    let resizeObserver = null;

    activeCallback = (res) => {
      if (res?.credential) {
        callbacksRef.current.onSuccess?.(res.credential);
      } else {
        callbacksRef.current.onError?.(
          new Error("No credential returned from Google"),
        );
      }
    };

    const renderGoogleBtn = (force = false) => {
      const googleId = window.google?.accounts?.id;
      if (!googleId || !containerRef.current || !buttonRef.current)
        return false;

      try {
        if (!isGoogleInitialized) {
          googleId.initialize({
            client_id: env.GOOGLE_CLIENT_ID,
            callback: (res) => activeCallback?.(res),
            auto_select: false,
            cancel_on_tap_outside: true,
          });
          isGoogleInitialized = true;
        }

        const measured = containerRef.current.clientWidth || 384;
        const targetWidth = Math.min(Math.max(Math.round(measured), 220), 400);

        if (!force && Math.abs(targetWidth - renderedWidthRef.current) < 2) {
          return true;
        }

        buttonRef.current.innerHTML = "";
        googleId.renderButton(buttonRef.current, {
          theme: "outline",
          size: "large",
          width: String(targetWidth),
          text,
          shape: "rectangular",
          logo_alignment: "center",
        });

        renderedWidthRef.current = targetWidth;
        setIsReady(true);
        return true;
      } catch (err) {
        callbacksRef.current.onError?.(err);
        return false;
      }
    };

    if (!renderGoogleBtn(true)) {
      checkInterval = setInterval(() => {
        if (renderGoogleBtn(true)) clearInterval(checkInterval);
      }, 200);
    }

    if (typeof ResizeObserver !== "undefined" && containerRef.current) {
      resizeObserver = new ResizeObserver(() => renderGoogleBtn(false));
      resizeObserver.observe(containerRef.current);
    }

    return () => {
      clearInterval(checkInterval);
      resizeObserver?.disconnect();
      activeCallback = null;
    };
  }, [text, hasClientId]);

  // When Google OAuth is not configured, render nothing. A disabled
  // "not configured" placeholder is a dead end and adds visual noise.
  if (!hasClientId) return null;

  const label = !isReady
    ? "Loading Google Sign-In..."
    : BUTTON_LABELS[text] || BUTTON_LABELS.continue_with;

  return (
    <div
      ref={containerRef}
      className={`group relative w-full h-10 overflow-hidden select-none transition-all ${borderRadius} ${
        disabled || !hasClientId ? "opacity-55 pointer-events-none" : ""
      }`}
    >
      <div
        className={`w-full h-full flex items-center justify-center gap-2.5 px-4 text-sm font-medium border transition-colors pointer-events-none ${borderRadius} ${
          !hasClientId
            ? "border-dashed border-slate-200 bg-slate-50 text-xs text-slate-400"
            : "border-slate-200/80 bg-white text-slate-700 group-hover:bg-slate-50"
        } ${className}`}
      >
        {hasClientId && isReady && (
          <svg
            className="w-4 h-4 shrink-0"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
            />
          </svg>
        )}
        <span className={!isReady ? "text-xs text-slate-400" : ""}>
          {label}
        </span>
      </div>

      {hasClientId && (
        <div
          ref={buttonRef}
          className="absolute inset-0 flex items-center justify-center opacity-[0.001] cursor-pointer"
        />
      )}
    </div>
  );
};

export default GoogleLoginButton;
