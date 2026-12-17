import { useEffect, useState, useCallback } from "react";
import { onSessionReset } from "../api/sessionEvents.js";

const onlineMap = new Map(); // userId -> { online: boolean, status: string, lastSeen: string|null }
const listeners = new Set();

const notify = () => {
  const snapshot = new Map(onlineMap);
  listeners.forEach((fn) => {
    try {
      fn(snapshot);
    } catch {
      // Ignore listener errors
    }
  });
};

export const setPresenceSnapshot = (users = []) => {
  onlineMap.clear();
  for (const u of users) {
    if (!u?.userId) continue;
    onlineMap.set(String(u.userId), {
      online: Boolean(u.online),
      status: u.status || (u.online ? "online" : "offline"),
      lastSeen: u.lastSeen || null,
    });
  }
  notify();
};

export const updatePresenceUser = ({ userId, online, status, lastSeen }) => {
  if (!userId) return;
  const resolvedOnline = Boolean(online) && status !== "invisible";
  onlineMap.set(String(userId), {
    online: resolvedOnline,
    status: resolvedOnline ? status || "online" : "offline",
    lastSeen: lastSeen || new Date().toISOString(),
  });
  notify();
};

onSessionReset(() => {
  onlineMap.clear();
  notify();
});

export const usePresence = () => {
  const [presenceMap, setPresenceMap] = useState(() => new Map(onlineMap));

  useEffect(() => {
    listeners.add(setPresenceMap);
    return () => {
      listeners.delete(setPresenceMap);
    };
  }, []);

  const isUserOnline = useCallback(
    (userId) => {
      if (!userId) return false;
      const entry = presenceMap.get(String(userId));
      return Boolean(entry?.online && entry?.status !== "invisible");
    },
    [presenceMap],
  );

  const getUserStatus = useCallback(
    (userId) => {
      if (!userId) return "offline";
      const entry = presenceMap.get(String(userId));
      if (!entry?.online || entry?.status === "invisible") return "offline";
      return entry.status || "online";
    },
    [presenceMap],
  );

  const getLastSeen = useCallback(
    (userId) => {
      if (!userId) return null;
      return presenceMap.get(String(userId))?.lastSeen || null;
    },
    [presenceMap],
  );

  return {
    presenceMap,
    isUserOnline,
    getUserStatus,
    getLastSeen,
    onlineCount: [...presenceMap.values()].filter((v) => v.online).length,
  };
};

export default usePresence;
