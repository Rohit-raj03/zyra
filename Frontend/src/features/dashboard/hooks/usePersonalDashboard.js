import { useState, useEffect, useCallback } from "react";
import { dashboardService } from "../services/dashboard.service.js";

/**
 * Feature Hook: usePersonalDashboard
 * Fetches server-calculated personal workspace statistics (my projects, assigned tasks,
 * due today, upcoming deadlines, overdue tasks, completion stats, and recent activities).
 */
export function usePersonalDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchSummary = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await dashboardService.getPersonalSummary();
      setData(res);
      return res;
    } catch (err) {
      setError(err?.message || "Failed to load dashboard summary");
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  return {
    dashboardData: data,
    loading,
    error,
    refreshDashboard: fetchSummary,
  };
}

export default usePersonalDashboard;
