import { storage } from "../utils/localStorage.js";

const AUTH_CHANNEL_NAME = "zyra_auth_sync";
const AUTH_SYNC_STORAGE_KEY = "zyra_auth_sync_event";

const SESSION_STORAGE_KEYS = [
  "auth_token",
  "auth_user",
  "auth_refresh_token",
  "agentrazira",
  "user_settings_notifications",
  "agentrateam_user_presence",
  // Actual weather cache key written by useWeather.js (WEATHER_CACHE_KEY).
  "zyra_weather_cache_v1",
  // Legacy key kept so older sessions are wiped too.
  "agentrateam_weather_cache",
];

const resetListeners = new Set();

/**
 * Subscribe feature cache reset handlers without introducing circular imports into axios.js.
 */
export const onSessionReset = (listener) => {
  if (typeof listener !== "function") return () => {};
  resetListeners.add(listener);
  return () => {
    resetListeners.delete(listener);
  };
};

/**
 * Invoke all registered cache cleanup handlers on logout or session termination.
 */
export const emitSessionReset = () => {
  resetListeners.forEach((listener) => {
    try {
      listener();
    } catch (err) {
      console.warn("Session reset listener failed:", err?.message);
    }
  });
};

/**
 * Purge all client-side auth, user, notification, presence, and weather cache keys.
 */
export const clearClientAuthStorage = () => {
  for (const key of SESSION_STORAGE_KEYS) {
    storage.remove(key);
  }
  if (typeof window !== "undefined" && window.sessionStorage) {
    try {
      window.sessionStorage.removeItem("auth_token");
      window.sessionStorage.removeItem("auth_user");
    } catch {
      // Ignore sessionStorage restrictions
    }
  }
};

let authChannel = null;
const getBroadcastChannel = () => {
  if (typeof BroadcastChannel === "undefined") return null;
  if (!authChannel) {
    try {
      authChannel = new BroadcastChannel(AUTH_CHANNEL_NAME);
    } catch {
      return null;
    }
  }
  return authChannel;
};

/**
 * Broadcast an auth lifecycle event (e.g. LOGOUT, LOGIN) across open browser tabs.
 */
export const broadcastAuthEvent = (type, payload = {}) => {
  const event = {
    type,
    payload,
    timestamp: Date.now(),
  };

  const channel = getBroadcastChannel();
  if (channel) {
    try {
      channel.postMessage(event);
    } catch {
      // Fallback to localStorage storage event below
    }
  }

  if (typeof window !== "undefined" && window.localStorage) {
    try {
      window.localStorage.setItem(AUTH_SYNC_STORAGE_KEY, JSON.stringify(event));
      window.localStorage.removeItem(AUTH_SYNC_STORAGE_KEY);
    } catch {
      // Ignore storage quota/security errors
    }
  }
};

/**
 * Subscribe to cross-tab auth lifecycle events.
 */
export const subscribeToAuthEvents = (handler) => {
  if (typeof handler !== "function") return () => {};

  const channel = getBroadcastChannel();
  const handleChannelMessage = (msg) => {
    if (msg?.data?.type) {
      handler(msg.data);
    }
  };

  const handleStorageEvent = (event) => {
    if (event.key !== AUTH_SYNC_STORAGE_KEY || !event.newValue) return;
    try {
      const parsed = JSON.parse(event.newValue);
      if (parsed?.type) {
        handler(parsed);
      }
    } catch {
      // Ignore malformed cross-tab messages
    }
  };

  channel?.addEventListener?.("message", handleChannelMessage);
  if (typeof window !== "undefined") {
    window.addEventListener("storage", handleStorageEvent);
  }

  return () => {
    channel?.removeEventListener?.("message", handleChannelMessage);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", handleStorageEvent);
    }
  };
};
