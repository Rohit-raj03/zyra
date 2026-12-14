import { useState, useEffect, useCallback, useRef } from "react";
import { isAbortError } from "../../features/dashboard/utils/requestCache.js";

/**
 * Shared Hook: usePaginatedQuery
 * Manages server-side paginated queries with AbortController cleanup,
 * automatic reset to page 1 when `queryKey` changes, and out-of-range clamping.
 */
export function usePaginatedQuery({ fetcher, queryKey = "", limit = 9 }) {
  const [pageState, setPageState] = useState({ page: 1, key: queryKey });
  const [refreshTick, setRefreshTick] = useState(0);
  const [result, setResult] = useState({
    sig: "",
    items: [],
    total: 0,
    totalPages: 1,
    error: "",
  });

  const fetcherRef = useRef(fetcher);
  useEffect(() => {
    fetcherRef.current = fetcher;
  }, [fetcher]);

  const effectivePage = pageState.key === queryKey ? pageState.page : 1;
  const currentRequestSig = `${queryKey}|p=${effectivePage}|l=${limit}|r=${refreshTick}`;
  const loading = result.sig !== currentRequestSig;

  const setPage = useCallback(
    (nextPage) => {
      setPageState({
        page: Math.max(1, Number(nextPage) || 1),
        key: queryKey,
      });
    },
    [queryKey],
  );

  const refetch = useCallback(
    (targetPage) => {
      if (targetPage !== undefined) {
        setPageState({
          page: Math.max(1, Number(targetPage) || 1),
          key: queryKey,
        });
      }
      setRefreshTick((t) => t + 1);
    },
    [queryKey],
  );

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const load = async () => {
      try {
        const res = await fetcherRef.current(
          { page: effectivePage, limit },
          { signal: controller.signal },
        );
        if (!active || controller.signal.aborted) return;

        const list = Array.isArray(res?.items) ? res.items : [];
        const serverTotal = Number(res?.total ?? list.length) || 0;
        const serverTotalPages = Math.max(
          1,
          Number(res?.totalPages) || Math.ceil(serverTotal / limit) || 1,
        );

        if (effectivePage > serverTotalPages && serverTotal > 0) {
          setPageState({ page: serverTotalPages, key: queryKey });
          return;
        }

        setResult({
          sig: currentRequestSig,
          items: list,
          total: serverTotal,
          totalPages: serverTotalPages,
          error: "",
        });
      } catch (err) {
        if (!active || isAbortError(err, controller.signal)) return;
        setResult((prev) => ({
          ...prev,
          sig: currentRequestSig,
          error: err?.message || "Failed to load items.",
        }));
      }
    };

    load();

    return () => {
      active = false;
      controller.abort();
    };
  }, [effectivePage, queryKey, limit, refreshTick, currentRequestSig]);

  return {
    items: result.items,
    page: effectivePage,
    total: result.total,
    totalPages: result.totalPages,
    loading,
    error: result.error,
    setPage,
    refetch,
  };
}

export default usePaginatedQuery;
