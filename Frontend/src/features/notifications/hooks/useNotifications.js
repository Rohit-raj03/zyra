import { useState, useEffect, useCallback, useRef } from "react";
import { notificationService } from "../services/notification.service.js";
import { onSessionReset } from "../../../shared/api/sessionEvents.js";
import {
  awaitWithAbortSignal,
  createAbortError,
  isAbortError,
  normalizeFetchArgs,
} from "../../dashboard/utils/requestCache.js";

let sharedNotificationsList = [];
let sharedHistoryList = [];
let sharedUnreadCount = 0;
let sharedLogsList = [];
let hasFetchedNotifications = false;
let hasFetchedHistory = false;
let hasFetchedLogs = false;
const notificationListeners = new Set();
const locallyHandledIds = new Set();
const locallyDismissedIds = new Set();
let lastMarkAllReadAt = 0;

let inFlightNotificationsPromise = null;
let inFlightNotificationsController = null;
const activeNotificationsCallers = new Set();

let inFlightHistoryPromise = null;
let inFlightHistoryController = null;
const activeHistoryCallers = new Set();

let inFlightLogsPromise = null;
let inFlightLogsController = null;
const activeLogsCallers = new Set();

let lastNotificationsFetchTimestamp = 0;
let lastHistoryFetchTimestamp = 0;
let lastLogsFetchTimestamp = 0;
let notificationsCacheEpoch = 0;
const NOTIFICATIONS_CACHE_TTL_MS = 15000;

const filterActiveUnread = (list = [], requestStartedAt = Date.now()) =>
  list.filter((n) => {
    const id = String(n?.id || n?._id || "");
    if (!id) return false;
    if (n.read || n.isRead || n.isDeleted) return false;
    if (locallyHandledIds.has(id) || locallyDismissedIds.has(id)) return false;
    if (lastMarkAllReadAt > 0 && requestStartedAt <= lastMarkAllReadAt) {
      const createdTime = n.createdAt ? new Date(n.createdAt).getTime() : 0;
      if (!createdTime || createdTime <= lastMarkAllReadAt) {
        return false;
      }
    }
    return true;
  });

const applyLocalStateToHistory = (list = [], requestStartedAt = Date.now()) =>
  list
    .filter((n) => {
      const id = String(n?.id || n?._id || "");
      return id && !n.isDeleted && !locallyDismissedIds.has(id);
    })
    .map((n) => {
      const id = String(n?.id || n?._id || "");
      const createdTime = n.createdAt ? new Date(n.createdAt).getTime() : 0;
      const markedAllBefore =
        lastMarkAllReadAt > 0 &&
        requestStartedAt <= lastMarkAllReadAt &&
        (!createdTime || createdTime <= lastMarkAllReadAt);
      if (locallyHandledIds.has(id) || markedAllBefore) {
        return { ...n, read: true, isRead: true };
      }
      return n;
    });

const notifyNotificationListeners = () => {
  notificationListeners.forEach((listener) =>
    listener({
      notifications: [...sharedNotificationsList],
      allNotifications: [...sharedHistoryList],
      unreadCount: sharedUnreadCount,
      logs: [...sharedLogsList],
    })
  );
};

export const hasFreshNotificationsCache = () =>
  hasFetchedNotifications &&
  Date.now() - lastNotificationsFetchTimestamp < NOTIFICATIONS_CACHE_TTL_MS;

export const hasFreshHistoryCache = () =>
  hasFetchedHistory &&
  Date.now() - lastHistoryFetchTimestamp < NOTIFICATIONS_CACHE_TTL_MS;

export const hasFreshLogsCache = () =>
  hasFetchedLogs &&
  Date.now() - lastLogsFetchTimestamp < NOTIFICATIONS_CACHE_TTL_MS;

export const clearNotificationsCache = () => {
  sharedNotificationsList = [];
  sharedHistoryList = [];
  sharedUnreadCount = 0;
  sharedLogsList = [];
  hasFetchedNotifications = false;
  hasFetchedHistory = false;
  hasFetchedLogs = false;
  lastNotificationsFetchTimestamp = 0;
  lastHistoryFetchTimestamp = 0;
  lastLogsFetchTimestamp = 0;
  lastMarkAllReadAt = 0;
  locallyHandledIds.clear();
  locallyDismissedIds.clear();
  notificationsCacheEpoch += 1;
  inFlightNotificationsController?.abort();
  inFlightNotificationsController = null;
  inFlightNotificationsPromise = null;
  activeNotificationsCallers.clear();
  inFlightHistoryController?.abort();
  inFlightHistoryController = null;
  inFlightHistoryPromise = null;
  activeHistoryCallers.clear();
  inFlightLogsController?.abort();
  inFlightLogsController = null;
  inFlightLogsPromise = null;
  activeLogsCallers.clear();
  notifyNotificationListeners();
};

onSessionReset(clearNotificationsCache);

export const pushIncomingNotification = (notification) => {
  if (!notification) return;
  const id = String(notification.id || notification._id || "");
  if (!id || locallyDismissedIds.has(id)) return;

  const alreadyInUnread = sharedNotificationsList.some(
    (n) => String(n.id || n._id) === id,
  );
  if (!alreadyInUnread && !notification.isRead && !notification.read) {
    sharedNotificationsList = [{ ...notification, id }, ...sharedNotificationsList];
    sharedUnreadCount += 1;
  }

  const alreadyInHistory = sharedHistoryList.some(
    (n) => String(n.id || n._id) === id,
  );
  if (!alreadyInHistory) {
    sharedHistoryList = [{ ...notification, id }, ...sharedHistoryList];
  }
  notifyNotificationListeners();
};

export const applyRealtimeNotificationRead = ({ id }) => {
  if (!id) return;
  const target = String(id);
  locallyHandledIds.add(target);
  const wasUnread = sharedNotificationsList.some(
    (n) => String(n.id || n._id) === target,
  );
  sharedNotificationsList = sharedNotificationsList.filter(
    (n) => String(n.id || n._id) !== target,
  );
  if (wasUnread && sharedUnreadCount > 0) {
    sharedUnreadCount -= 1;
  }
  sharedHistoryList = sharedHistoryList.map((n) =>
    String(n.id || n._id) === target ? { ...n, isRead: true, read: true } : n,
  );
  notifyNotificationListeners();
};

export const applyRealtimeNotificationReadAll = () => {
  lastMarkAllReadAt = Date.now();
  sharedNotificationsList = [];
  sharedUnreadCount = 0;
  sharedHistoryList = sharedHistoryList.map((n) => ({
    ...n,
    isRead: true,
    read: true,
  }));
  notifyNotificationListeners();
};

export const applyRealtimeNotificationDeleted = ({ id, unreadCount }) => {
  if (!id) return;
  const target = String(id);
  locallyDismissedIds.add(target);
  sharedNotificationsList = sharedNotificationsList.filter(
    (n) => String(n.id || n._id) !== target,
  );
  sharedHistoryList = sharedHistoryList.filter(
    (n) => String(n.id || n._id) !== target,
  );
  if (typeof unreadCount === "number") {
    sharedUnreadCount = unreadCount;
  }
  notifyNotificationListeners();
};

export async function fetchNotificationsWithCache(
  forceOrOptions = false,
  maybeOptions = {},
  { onLoadingChange } = {}
) {
  const { force, signal } = normalizeFetchArgs(forceOrOptions, maybeOptions);
  if (signal?.aborted) {
    throw createAbortError();
  }

  if (!force && hasFreshNotificationsCache()) {
    return {
      notifications: sharedNotificationsList,
      unreadCount: sharedUnreadCount,
    };
  }

  if (
    inFlightNotificationsPromise &&
    !inFlightNotificationsController?.signal.aborted &&
    activeNotificationsCallers.size > 0
  ) {
    return awaitWithAbortSignal(
      inFlightNotificationsPromise,
      inFlightNotificationsController,
      activeNotificationsCallers,
      signal
    );
  }

  const controller = new AbortController();
  const requestEpoch = notificationsCacheEpoch;
  const requestStartedAt = Date.now();
  inFlightNotificationsController = controller;

  const promise = (async () => {
    try {
      if (!hasFetchedNotifications) {
        onLoadingChange?.(true);
      }
      const res = await notificationService.getNotifications(
        { unreadOnly: true },
        { signal: controller.signal }
      );
      if (requestEpoch !== notificationsCacheEpoch || controller.signal.aborted) {
        return undefined;
      }
      const rawList = res?.notifications || res?.data || [];
      if (Array.isArray(rawList)) {
        const unreadList = filterActiveUnread(rawList, requestStartedAt);
        sharedNotificationsList = unreadList;
        sharedUnreadCount =
          requestStartedAt > lastMarkAllReadAt &&
          locallyHandledIds.size === 0 &&
          locallyDismissedIds.size === 0 &&
          typeof res?.unreadCount === "number"
            ? res.unreadCount
            : unreadList.length;
        hasFetchedNotifications = true;
        lastNotificationsFetchTimestamp = Date.now();
        notifyNotificationListeners();
      }
      return {
        notifications: sharedNotificationsList,
        unreadCount: sharedUnreadCount,
      };
    } catch (err) {
      if (
        requestEpoch === notificationsCacheEpoch &&
        !isAbortError(err, controller.signal)
      ) {
        console.warn("Could not fetch notifications from backend:", err.message);
      }
      throw err;
    } finally {
      if (inFlightNotificationsController === controller) {
        inFlightNotificationsPromise = null;
        inFlightNotificationsController = null;
        activeNotificationsCallers.clear();
        onLoadingChange?.(false);
      }
    }
  })();

  inFlightNotificationsPromise = promise;

  return awaitWithAbortSignal(
    promise,
    controller,
    activeNotificationsCallers,
    signal
  );
}

export async function fetchHistoryWithCache(
  forceOrOptions = false,
  maybeOptions = {},
  { onLoadingChange } = {}
) {
  const { force, signal } = normalizeFetchArgs(forceOrOptions, maybeOptions);
  if (signal?.aborted) {
    throw createAbortError();
  }

  if (!force && hasFreshHistoryCache()) {
    return sharedHistoryList;
  }

  if (
    inFlightHistoryPromise &&
    !inFlightHistoryController?.signal.aborted &&
    activeHistoryCallers.size > 0
  ) {
    return awaitWithAbortSignal(
      inFlightHistoryPromise,
      inFlightHistoryController,
      activeHistoryCallers,
      signal
    );
  }

  const controller = new AbortController();
  const requestEpoch = notificationsCacheEpoch;
  const requestStartedAt = Date.now();
  inFlightHistoryController = controller;

  const promise = (async () => {
    try {
      if (!hasFetchedHistory) {
        onLoadingChange?.(true);
      }
      const res = await notificationService.getNotifications({
        signal: controller.signal,
      });
      if (requestEpoch !== notificationsCacheEpoch || controller.signal.aborted) {
        return undefined;
      }
      const rawList = res?.notifications || res?.data || [];
      if (Array.isArray(rawList)) {
        sharedHistoryList = applyLocalStateToHistory(rawList, requestStartedAt);
        hasFetchedHistory = true;
        lastHistoryFetchTimestamp = Date.now();
        notifyNotificationListeners();
      }
      return sharedHistoryList;
    } catch (err) {
      if (
        requestEpoch === notificationsCacheEpoch &&
        !isAbortError(err, controller.signal)
      ) {
        console.warn("Could not fetch notification history:", err.message);
      }
      throw err;
    } finally {
      if (inFlightHistoryController === controller) {
        inFlightHistoryPromise = null;
        inFlightHistoryController = null;
        activeHistoryCallers.clear();
        onLoadingChange?.(false);
      }
    }
  })();

  inFlightHistoryPromise = promise;

  return awaitWithAbortSignal(
    promise,
    controller,
    activeHistoryCallers,
    signal
  );
}

export async function fetchLogsWithCache(
  forceOrOptions = false,
  maybeOptions = {},
  { onLoadingChange } = {}
) {
  const { force, signal } = normalizeFetchArgs(forceOrOptions, maybeOptions);
  if (signal?.aborted) {
    throw createAbortError();
  }

  if (!force && hasFreshLogsCache()) {
    return sharedLogsList;
  }

  if (
    inFlightLogsPromise &&
    !inFlightLogsController?.signal.aborted &&
    activeLogsCallers.size > 0
  ) {
    return awaitWithAbortSignal(
      inFlightLogsPromise,
      inFlightLogsController,
      activeLogsCallers,
      signal
    );
  }

  const controller = new AbortController();
  const requestEpoch = notificationsCacheEpoch;
  inFlightLogsController = controller;

  const promise = (async () => {
    try {
      if (!hasFetchedLogs) {
        onLoadingChange?.(true);
      }
      const res = await notificationService.getPersonalizedLogs({
        signal: controller.signal,
      });
      if (requestEpoch !== notificationsCacheEpoch || controller.signal.aborted) {
        return undefined;
      }
      const list = res?.logs || res?.data || [];
      if (Array.isArray(list)) {
        sharedLogsList = list;
        hasFetchedLogs = true;
        lastLogsFetchTimestamp = Date.now();
        notifyNotificationListeners();
      }
      return sharedLogsList;
    } catch (err) {
      if (
        requestEpoch === notificationsCacheEpoch &&
        !isAbortError(err, controller.signal)
      ) {
        console.warn("Could not fetch personalized member logs:", err.message);
      }
      throw err;
    } finally {
      if (inFlightLogsController === controller) {
        inFlightLogsPromise = null;
        inFlightLogsController = null;
        activeLogsCallers.clear();
        onLoadingChange?.(false);
      }
    }
  })();

  inFlightLogsPromise = promise;

  return awaitWithAbortSignal(promise, controller, activeLogsCallers, signal);
}

/**
 * Feature Hook: useNotifications
 * Connects to backend /api/notifications?unreadOnly=true (panel unread feed) and
 * /api/notifications (full read+unread activity history) with optimistic removal and stale-read guards.
 */
export function useNotifications(options = {}) {
  const { autoFetch = true } = options;
  const [notifications, setNotifications] = useState(sharedNotificationsList);
  const [allNotifications, setAllNotifications] = useState(sharedHistoryList);
  const [unreadCount, setUnreadCount] = useState(sharedUnreadCount);
  const [logs, setLogs] = useState(sharedLogsList);
  const [loading, setLoading] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [logsLoading, setLogsLoading] = useState(false);
  const isMountedRef = useRef(true);

  const fetchNotifications = useCallback(
    (forceOrOptions = false, maybeOptions = {}) =>
      fetchNotificationsWithCache(forceOrOptions, maybeOptions, {
        onLoadingChange: (nextLoading) => {
          if (isMountedRef.current) {
            setLoading(nextLoading);
          }
        },
      }),
    []
  );

  const refreshHistory = useCallback(
    (forceOrOptions = false, maybeOptions = {}) =>
      fetchHistoryWithCache(forceOrOptions, maybeOptions, {
        onLoadingChange: (nextLoading) => {
          if (isMountedRef.current) {
            setHistoryLoading(nextLoading);
          }
        },
      }),
    []
  );

  const fetchLogs = useCallback(
    (forceOrOptions = false, maybeOptions = {}) =>
      fetchLogsWithCache(forceOrOptions, maybeOptions, {
        onLoadingChange: (nextLoading) => {
          if (isMountedRef.current) {
            setLogsLoading(nextLoading);
          }
        },
      }),
    []
  );

  useEffect(() => {
    isMountedRef.current = true;
    const updateLocal = (state) => {
      setNotifications(state.notifications);
      setAllNotifications(state.allNotifications);
      setUnreadCount(state.unreadCount);
      setLogs(state.logs);
    };
    notificationListeners.add(updateLocal);
    updateLocal({
      notifications: [...sharedNotificationsList],
      allNotifications: [...sharedHistoryList],
      unreadCount: sharedUnreadCount,
      logs: [...sharedLogsList],
    });

    let controller = null;
    if (autoFetch) {
      controller = new AbortController();
      fetchNotifications(false, { signal: controller.signal }).catch(() => {});
    }

    return () => {
      isMountedRef.current = false;
      controller?.abort();
      notificationListeners.delete(updateLocal);
    };
  }, [autoFetch, fetchNotifications]);

  const markAllAsRead = useCallback(async () => {
    lastMarkAllReadAt = Date.now();
    sharedNotificationsList.forEach((n) => {
      const id = String(n?.id || n?._id || "");
      if (id) locallyHandledIds.add(id);
    });
    sharedNotificationsList = [];
    sharedUnreadCount = 0;
    sharedHistoryList = sharedHistoryList.map((n) => ({
      ...n,
      read: true,
      isRead: true,
    }));
    sharedLogsList = sharedLogsList.map((log) =>
      log.source === "notification" ? { ...log, isRead: true } : log
    );
    lastNotificationsFetchTimestamp = Date.now();
    lastHistoryFetchTimestamp = Date.now();
    notifyNotificationListeners();

    try {
      await notificationService.markAllAsRead();
    } catch {
      // optimistic removal retained; next manual refresh reconciles
    }
  }, []);

  const markAsRead = useCallback(async (id) => {
    if (!id) return;
    const strId = String(id);
    locallyHandledIds.add(strId);

    const wasUnread = sharedNotificationsList.some(
      (n) => String(n.id || n._id) === strId
    );
    sharedNotificationsList = sharedNotificationsList.filter(
      (n) => String(n.id || n._id) !== strId
    );
    if (wasUnread) {
      sharedUnreadCount = Math.max(
        0,
        sharedUnreadCount > 0 ? sharedUnreadCount - 1 : sharedNotificationsList.length
      );
    }
    if (sharedNotificationsList.length === 0 && sharedUnreadCount > 0) {
      sharedUnreadCount = 0;
    }
    sharedHistoryList = sharedHistoryList.map((n) =>
      String(n.id || n._id) === strId ? { ...n, read: true, isRead: true } : n
    );
    sharedLogsList = sharedLogsList.map((log) =>
      log.id === `notif-${strId}` ? { ...log, isRead: true } : log
    );
    lastNotificationsFetchTimestamp = Date.now();
    notifyNotificationListeners();

    try {
      await notificationService.markAsRead(strId);
    } catch {
      // optimistic removal retained; next manual refresh reconciles
    }
  }, []);

  const dismissNotification = useCallback(async (id) => {
    if (!id) return;
    const strId = String(id);
    locallyDismissedIds.add(strId);
    locallyHandledIds.add(strId);

    const wasUnread = sharedNotificationsList.some(
      (n) => String(n.id || n._id) === strId
    );
    sharedNotificationsList = sharedNotificationsList.filter(
      (n) => String(n.id || n._id) !== strId
    );
    if (wasUnread) {
      sharedUnreadCount = Math.max(
        0,
        sharedUnreadCount > 0 ? sharedUnreadCount - 1 : sharedNotificationsList.length
      );
    }
    sharedHistoryList = sharedHistoryList.filter(
      (n) => String(n.id || n._id) !== strId
    );
    sharedLogsList = sharedLogsList.filter((log) => log.id !== `notif-${strId}`);
    lastNotificationsFetchTimestamp = Date.now();
    lastHistoryFetchTimestamp = Date.now();
    notifyNotificationListeners();

    try {
      const res = await notificationService.dismissNotification(strId);
      if (typeof res?.unreadCount === "number") {
        sharedUnreadCount = res.unreadCount;
        notifyNotificationListeners();
      }
    } catch {
      // optimistic removal retained; next manual refresh reconciles
    }
  }, []);

  return {
    notifications,
    allNotifications,
    unreadCount,
    logs,
    loading,
    historyLoading,
    logsLoading,
    markAllAsRead,
    markAsRead,
    dismissNotification,
    refreshNotifications: fetchNotifications,
    refreshHistory,
    fetchLogs,
  };
}

export default useNotifications;
