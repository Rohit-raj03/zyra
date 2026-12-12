import { useState, useEffect, useCallback, useRef } from "react";
import { dashboardService } from "../services/dashboard.service.js";
import { onSessionReset } from "../../../shared/api/sessionEvents.js";
import {
  awaitWithAbortSignal,
  createAbortError,
  isAbortError,
  normalizeFetchArgs,
} from "../utils/requestCache.js";

let sharedDashboardData = null;
let hasFetchedDashboard = false;
let lastDashboardFetchTimestamp = 0;
let inFlightDashboardPromise = null;
let inFlightDashboardController = null;
const activeDashboardCallers = new Set();
let dashboardCacheEpoch = 0;
const DASHBOARD_CACHE_TTL_MS = 15000;
const dashboardListeners = new Set();

const notifyDashboardListeners = () => {
  dashboardListeners.forEach((listener) => {
    listener(sharedDashboardData);
  });
};

export const hasFreshPersonalDashboardCache = () =>
  hasFetchedDashboard &&
  Date.now() - lastDashboardFetchTimestamp < DASHBOARD_CACHE_TTL_MS;

export const clearPersonalDashboardCache = () => {
  sharedDashboardData = null;
  hasFetchedDashboard = false;
  lastDashboardFetchTimestamp = 0;
  dashboardCacheEpoch += 1;
  inFlightDashboardController?.abort();
  inFlightDashboardController = null;
  inFlightDashboardPromise = null;
  activeDashboardCallers.clear();
  notifyDashboardListeners();
};

onSessionReset(clearPersonalDashboardCache);

export async function fetchPersonalDashboardSummary(
  forceOrOptions = false,
  maybeOptions = {}
) {
  const { force, signal } = normalizeFetchArgs(forceOrOptions, maybeOptions);
  if (signal?.aborted) {
    throw createAbortError();
  }

  if (!force && hasFreshPersonalDashboardCache()) {
    return sharedDashboardData;
  }

  if (
    inFlightDashboardPromise &&
    !inFlightDashboardController?.signal.aborted &&
    activeDashboardCallers.size > 0
  ) {
    return awaitWithAbortSignal(
      inFlightDashboardPromise,
      inFlightDashboardController,
      activeDashboardCallers,
      signal
    );
  }

  const controller = new AbortController();
  const requestEpoch = dashboardCacheEpoch;
  inFlightDashboardController = controller;

  const promise = (async () => {
    try {
      const res = await dashboardService.getPersonalSummary({
        signal: controller.signal,
      });
      if (requestEpoch !== dashboardCacheEpoch || controller.signal.aborted) {
        return undefined;
      }
      sharedDashboardData = res ?? null;
      hasFetchedDashboard = true;
      lastDashboardFetchTimestamp = Date.now();
      notifyDashboardListeners();
      return sharedDashboardData;
    } finally {
      if (inFlightDashboardController === controller) {
        inFlightDashboardPromise = null;
        inFlightDashboardController = null;
        activeDashboardCallers.clear();
      }
    }
  })();

  inFlightDashboardPromise = promise;

  return awaitWithAbortSignal(
    promise,
    controller,
    activeDashboardCallers,
    signal
  );
}

/**
 * Feature Hook: usePersonalDashboard
 * Fetches server-calculated personal workspace statistics (my projects, assigned tasks,
 * due today, upcoming deadlines, overdue tasks, completion stats, and recent activities)
 * with 15s TTL caching, in-flight deduplication, session reset, and AbortController cleanup.
 */
export function usePersonalDashboard(options = {}) {
  const { autoFetch = true } = options;
  const [data, setData] = useState(() => sharedDashboardData);
  const [loading, setLoading] = useState(() => !hasFreshPersonalDashboardCache());
  const [error, setError] = useState(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    const handleUpdate = (nextData) => {
      setData(nextData);
    };
    dashboardListeners.add(handleUpdate);
    setData(sharedDashboardData);

    return () => {
      isMountedRef.current = false;
      dashboardListeners.delete(handleUpdate);
    };
  }, []);

  const fetchSummary = useCallback(
    async (forceOrOptions = false, maybeOptions = {}) => {
      const { force, signal } = normalizeFetchArgs(forceOrOptions, maybeOptions);
      if (signal?.aborted) {
        throw createAbortError();
      }

      const willHitCache = !force && hasFreshPersonalDashboardCache();
      if (!willHitCache && !hasFetchedDashboard && isMountedRef.current) {
        setLoading(true);
      }
      if (!willHitCache && isMountedRef.current) {
        setError(null);
      }

      try {
        const res = await fetchPersonalDashboardSummary(force, { signal });
        if (isMountedRef.current && res !== undefined) {
          setData(res);
        }
        return res;
      } catch (err) {
        if (!isAbortError(err, signal) && isMountedRef.current) {
          setError(err?.message || "Failed to load dashboard summary");
        }
        throw err;
      } finally {
        if (isMountedRef.current && !signal?.aborted) {
          setLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    if (!autoFetch) return undefined;
    const controller = new AbortController();
    fetchSummary(false, { signal: controller.signal }).catch(() => {});
    return () => {
      controller.abort();
    };
  }, [autoFetch, fetchSummary]);

  return {
    dashboardData: data,
    loading,
    error,
    refreshDashboard: fetchSummary,
  };
}

export default usePersonalDashboard;
