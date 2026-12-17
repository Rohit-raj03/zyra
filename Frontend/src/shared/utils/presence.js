import { useState, useEffect, useCallback } from "react";
import { emitSocketEvent } from "../services/socket.service.js";
import { SOCKET_EVENTS } from "../constants/socketEvents.js";

export const PRESENCE_STORAGE_KEY = "agentrateam_user_presence";
export const PRESENCE_CHANGE_EVENT = "agentrateam:presence-change";

const VALID_STATUSES = new Set(["online", "idle", "dnd", "invisible"]);

/**
 * Reads the persisted user presence status from localStorage.
 * Defaults to "online" if unset or invalid.
 */
export const getUserPresence = () => {
  try {
    const stored = localStorage.getItem(PRESENCE_STORAGE_KEY);
    if (stored && VALID_STATUSES.has(stored)) {
      return stored;
    }
  } catch {
    // Ignore storage read errors
  }
  return "online";
};

/**
 * Persists the user presence status and notifies listeners across the app.
 */
export const setUserPresence = (status) => {
  const nextStatus = VALID_STATUSES.has(status) ? status : "online";
  try {
    localStorage.setItem(PRESENCE_STORAGE_KEY, nextStatus);
  } catch {
    // Ignore storage write errors
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent(PRESENCE_CHANGE_EVENT, { detail: nextStatus })
    );
  }
  emitSocketEvent(SOCKET_EVENTS.PRESENCE_STATUS, { status: nextStatus });
  return nextStatus;
};

/**
 * Returns true when the user has enabled Do Not Disturb ("dnd").
 */
export const isDoNotDisturb = () => getUserPresence() === "dnd";

/**
 * React hook keeping components synchronized with user presence status.
 */
export const useUserPresence = () => {
  const [status, setStatus] = useState(() => getUserPresence());

  useEffect(() => {
    const handlePresenceEvent = (event) => {
      const next = event?.detail;
      setStatus(VALID_STATUSES.has(next) ? next : getUserPresence());
    };

    const handleStorage = (event) => {
      if (event.key === PRESENCE_STORAGE_KEY) {
        setStatus(getUserPresence());
      }
    };

    window.addEventListener(PRESENCE_CHANGE_EVENT, handlePresenceEvent);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(PRESENCE_CHANGE_EVENT, handlePresenceEvent);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  const updateStatus = useCallback((nextStatus) => {
    const resolved = setUserPresence(nextStatus);
    setStatus(resolved);
  }, []);

  return [status, updateStatus];
};
