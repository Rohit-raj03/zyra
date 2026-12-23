import React, { useEffect, useState, useCallback, useRef } from "react";
import { PhoneOff, Video } from "lucide-react";
import { Modal } from "../../../shared/components/ui/Modal.jsx";
import { Avatar } from "../../../shared/components/ui/Avatar.jsx";
import { Button } from "../../../shared/components/ui/Button.jsx";
import { SOCKET_EVENTS } from "../../../shared/constants/socketEvents.js";
import { emitSocketEvent } from "../../../shared/services/socket.service.js";
import { showToast } from "../../../shared/utils/toast.js";

const DEFAULT_TIMEOUT_MS = 20_000;

/**
 * Global Realtime Component: IncomingCallModal
 * Displays incoming 1:1 Google Meet call alerts with Join/Decline actions,
 * auto-dismisses on timeout, and cleans up all socket listeners on unmount.
 */
export const IncomingCallModal = ({ socket }) => {
  const [incomingCall, setIncomingCall] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(20);
  const dismissTimerRef = useRef(null);
  const countdownRef = useRef(null);

  const clearTimers = useCallback(() => {
    if (dismissTimerRef.current) {
      clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
    if (countdownRef.current) {
      clearInterval(countdownRef.current);
      countdownRef.current = null;
    }
  }, []);

  const dismissCall = useCallback(() => {
    clearTimers();
    setIncomingCall(null);
  }, [clearTimers]);

  useEffect(() => {
    if (!socket) return undefined;

    const handleIncoming = (payload) => {
      if (!payload?.callId || !payload?.meetLink) return;
      clearTimers();

      const timeoutMs = Number(payload.timeoutMs) || DEFAULT_TIMEOUT_MS;
      const initialSecs = Math.max(1, Math.ceil(timeoutMs / 1000));
      setIncomingCall(payload);
      setSecondsLeft(initialSecs);

      countdownRef.current = setInterval(() => {
        setSecondsLeft((prev) => (prev > 1 ? prev - 1 : 0));
      }, 1000);

      dismissTimerRef.current = setTimeout(() => {
        dismissCall();
        showToast.info(`Missed call from ${payload.callerName || "a teammate"}`);
      }, timeoutMs);
    };

    const handleCancel = (payload) => {
      setIncomingCall((current) => {
        if (current && (!payload?.callId || current.callId === payload.callId)) {
          clearTimers();
          showToast.info("Call cancelled.");
          return null;
        }
        return current;
      });
    };

    const handleMissed = (payload) => {
      setIncomingCall((current) => {
        if (current && (!payload?.callId || current.callId === payload.callId)) {
          clearTimers();
          return null;
        }
        return current;
      });
    };

    socket.on(SOCKET_EVENTS.CALL_INCOMING, handleIncoming);
    socket.on(SOCKET_EVENTS.CALL_CANCEL, handleCancel);
    socket.on(SOCKET_EVENTS.CALL_MISSED, handleMissed);

    return () => {
      clearTimers();
      socket.off(SOCKET_EVENTS.CALL_INCOMING, handleIncoming);
      socket.off(SOCKET_EVENTS.CALL_CANCEL, handleCancel);
      socket.off(SOCKET_EVENTS.CALL_MISSED, handleMissed);
    };
  }, [socket, clearTimers, dismissCall]);

  const handleDecline = () => {
    if (incomingCall?.callId) {
      emitSocketEvent(SOCKET_EVENTS.CALL_DECLINE, {
        callId: incomingCall.callId,
      });
    }
    dismissCall();
  };

  const handleJoin = () => {
    if (incomingCall?.callId) {
      emitSocketEvent(SOCKET_EVENTS.CALL_ACCEPT, {
        callId: incomingCall.callId,
      });
    }
    dismissCall();
  };

  if (!incomingCall) return null;

  return (
    <Modal
      isOpen={Boolean(incomingCall)}
      onClose={handleDecline}
      maxWidth="max-w-sm"
      title="Incoming Google Meet"
      subtitle={`Auto-dismissing in ${secondsLeft}s`}
      icon={
        <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200/80 flex items-center justify-center">
          <img
            src="/Google_Meet_icon.svg"
            alt="Google Meet"
            className="w-5 h-5"
          />
        </div>
      }
    >
      <div className="space-y-5 text-center">
        <div className="flex flex-col items-center gap-2.5">
          <Avatar
            src={incomingCall.callerAvatar}
            name={incomingCall.callerName || "Teammate"}
            size="lg"
            className="w-16 h-16 ring-4 ring-emerald-50"
          />
          <div>
            <p className="text-base font-bold text-slate-900">
              {incomingCall.callerName || "Teammate"}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              is inviting you to a quick 1:1 call
            </p>
          </div>
        </div>

        <div className="flex items-center justify-center gap-2.5 pt-2 border-t border-slate-100">
          <Button
            type="button"
            variant="secondary"
            size="md"
            leftIcon={PhoneOff}
            onClick={handleDecline}
            className="flex-1 text-rose-600 border-rose-200 hover:bg-rose-50 hover:text-rose-700"
          >
            Decline
          </Button>
          <a
            href={incomingCall.meetLink}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleJoin}
            className="flex-1 h-10 px-4 rounded-xl bg-[#00832D] hover:bg-[#006B24] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <Video size={15} />
            <span>Join</span>
          </a>
        </div>
      </div>
    </Modal>
  );
};

export default IncomingCallModal;
