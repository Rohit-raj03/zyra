/**
 * Coordinates independent dashboard API requests concurrently via `Promise.allSettled`
 * with `AbortController` signal forwarding.
 */
export async function orchestrateDashboardFetch({
  refreshDashboard,
  fetchTasks,
  fetchProjects,
  refreshNotifications,
  force = false,
  signal,
} = {}) {
  if (signal?.aborted) {
    return [];
  }

  const tasks = [
    typeof refreshDashboard === "function"
      ? refreshDashboard(force, { signal })
      : Promise.resolve(null),
    typeof fetchTasks === "function"
      ? fetchTasks(force, { signal })
      : Promise.resolve(null),
    typeof fetchProjects === "function"
      ? fetchProjects(force, { signal })
      : Promise.resolve(null),
    typeof refreshNotifications === "function"
      ? refreshNotifications(force, { signal })
      : Promise.resolve(null),
  ];

  return Promise.allSettled(tasks);
}

export default orchestrateDashboardFetch;
