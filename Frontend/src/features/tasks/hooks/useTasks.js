import { useEffect, useCallback, useRef, useMemo } from "react";
import { useSelector, useDispatch } from "react-redux";
import {
  setTasks,
  setLoading,
  setError,
  addTask as addTaskAction,
  updateTask as updateTaskAction,
  deleteTask as deleteTaskAction,
  setTaskFilter,
  setTaskSearch,
  toggleSubtask as toggleSubtaskAction,
} from "../store/taskSlice.js";
import { taskService } from "../services/task.service.js";
import { showToast, extractErrorMessage } from "../../../shared/utils/toast.js";
import { onSessionReset } from "../../../shared/api/sessionEvents.js";
import {
  awaitWithAbortSignal,
  createAbortError,
  isAbortError,
  normalizeFetchArgs,
} from "../../dashboard/utils/requestCache.js";

// Global cache and request deduplication state
let sharedTasksList = [];
let hasFetchedTasks = false;
let inFlightTasksPromise = null;
let inFlightTasksController = null;
const activeTasksCallers = new Set();
let lastTasksFetchTimestamp = 0;
let tasksCacheEpoch = 0;
const CACHE_TTL_MS = 15000; // 15 seconds cache window

export const hasFreshTasksCache = () =>
  hasFetchedTasks && Date.now() - lastTasksFetchTimestamp < CACHE_TTL_MS;

export const clearTasksCache = () => {
  sharedTasksList = [];
  hasFetchedTasks = false;
  tasksCacheEpoch += 1;
  inFlightTasksController?.abort();
  inFlightTasksController = null;
  inFlightTasksPromise = null;
  activeTasksCallers.clear();
  lastTasksFetchTimestamp = 0;
};

onSessionReset(clearTasksCache);

export async function fetchTasksWithCache(
  forceOrOptions = false,
  maybeOptions = {},
  { dispatch, getCurrentTasks } = {}
) {
  const { force, signal } = normalizeFetchArgs(forceOrOptions, maybeOptions);
  if (signal?.aborted) {
    throw createAbortError();
  }

  if (!force && hasFreshTasksCache()) {
    return typeof getCurrentTasks === "function"
      ? getCurrentTasks()
      : sharedTasksList;
  }

  if (
    inFlightTasksPromise &&
    !inFlightTasksController?.signal.aborted &&
    activeTasksCallers.size > 0
  ) {
    return awaitWithAbortSignal(
      inFlightTasksPromise,
      inFlightTasksController,
      activeTasksCallers,
      signal
    );
  }

  const controller = new AbortController();
  const requestEpoch = tasksCacheEpoch;
  inFlightTasksController = controller;

  const promise = (async () => {
    try {
      if (!hasFetchedTasks) {
        dispatch?.(setLoading(true));
      }
      const res = await taskService.getTasks(
        { scope: "mine" },
        { signal: controller.signal }
      );
      if (requestEpoch !== tasksCacheEpoch || controller.signal.aborted) {
        return undefined;
      }
      const serverTasks = res?.tasks || res?.data;
      if (Array.isArray(serverTasks)) {
        sharedTasksList = serverTasks;
        hasFetchedTasks = true;
        lastTasksFetchTimestamp = Date.now();
        dispatch?.(setTasks(serverTasks));
      }
      return serverTasks;
    } catch (err) {
      if (
        requestEpoch === tasksCacheEpoch &&
        !isAbortError(err, controller.signal)
      ) {
        console.warn("Could not fetch tasks from server:", err.message);
        dispatch?.(setError(err.message));
      }
      throw err;
    } finally {
      if (inFlightTasksController === controller) {
        inFlightTasksPromise = null;
        inFlightTasksController = null;
        activeTasksCallers.clear();
        dispatch?.(setLoading(false));
      }
    }
  })();

  inFlightTasksPromise = promise;

  return awaitWithAbortSignal(promise, controller, activeTasksCallers, signal);
}

export function useTasks(options = {}) {
  const { autoFetch = true } = options;
  const dispatch = useDispatch();
  const { tasks, filter, search, loading, error } = useSelector(
    (state) => state.tasks
  );

  const tasksRef = useRef(tasks);
  useEffect(() => {
    tasksRef.current = tasks;
  }, [tasks]);

  const fetchTasks = useCallback(
    (forceOrOptions = false, maybeOptions = {}) =>
      fetchTasksWithCache(forceOrOptions, maybeOptions, {
        dispatch,
        getCurrentTasks: () => tasksRef.current,
      }),
    [dispatch]
  );

  useEffect(() => {
    if (!autoFetch) return undefined;
    const controller = new AbortController();
    fetchTasks(false, { signal: controller.signal }).catch(() => {});
    return () => {
      controller.abort();
    };
  }, [autoFetch, fetchTasks]);

  const filteredTasks = useMemo(() => {
    const q = search.toLowerCase();
    return tasks.filter((task) => {
      const isIndividual =
        task.isIndividual ||
        (!task.project && !task.projectId) ||
        task.projectName === "Individual Task";

      const matchesFilter =
        filter === "ALL" ||
        (filter === "INDIVIDUAL" && isIndividual) ||
        task.status === filter ||
        task.status?.toUpperCase() === filter.toUpperCase();

      const matchesSearch =
        !search ||
        task.title?.toLowerCase().includes(q) ||
        task.description?.toLowerCase().includes(q) ||
        task.assignedTo?.toLowerCase().includes(q) ||
        task.projectName?.toLowerCase().includes(q) ||
        task.tags?.some((t) => t.toLowerCase().includes(q));

      return matchesFilter && matchesSearch;
    });
  }, [tasks, filter, search]);

  const handleAddTask = async (taskData) => {
    const taskPromise = (async () => {
      const res = await taskService.createTask(taskData);
      const created = res?.task || res?.data || taskData;
      dispatch(addTaskAction(created));
      return created;
    })();

    return showToast.promise(taskPromise, {
      loading: "Creating task...",
      success: "Task created.",
      error: (err) => extractErrorMessage(err, "Failed to create task"),
    });
  };

  const handleUpdateTask = async (taskData, options = {}) => {
    const taskId = taskData.id || taskData._id;

    // Silent updates (e.g. subtask toggle) don't trigger intrusive notifications
    if (options.silent) {
      try {
        await taskService.updateTask(taskId, taskData);
      } catch (err) {
        console.warn("Could not persist silent task update:", err.message);
      }
      dispatch(updateTaskAction(taskData));
      return taskData;
    }

    const updatePromise = (async () => {
      const res = await taskService.updateTask(taskId, taskData);
      const updated = res?.task || res?.data || taskData;
      dispatch(updateTaskAction(updated));
      return updated;
    })();

    return showToast.promise(updatePromise, {
      loading: "Updating task...",
      success: "Task updated.",
      error: (err) => extractErrorMessage(err, "Failed to update task"),
    });
  };

  const handleDeleteTask = async (id, reason) => {
    const deletePromise = (async () => {
      await taskService.deleteTask(id, reason);
      dispatch(deleteTaskAction(id));
      return true;
    })();

    return showToast.promise(deletePromise, {
      loading: "Deleting task...",
      success: "Task deleted.",
      error: (err) => extractErrorMessage(err, "Failed to delete task"),
    });
  };

  const handleToggleSubtask = async (taskId, subtaskId) => {
    dispatch(toggleSubtaskAction({ taskId, subtaskId }));
    try {
      await taskService.toggleSubtask(taskId, subtaskId);
    } catch (err) {
      console.warn("Error persisting subtask toggle:", err.message);
    }
  };

  return {
    tasks: filteredTasks,
    allTasks: tasks,
    filter,
    search,
    loading,
    error,
    fetchTasks,
    addTask: handleAddTask,
    updateTask: handleUpdateTask,
    deleteTask: handleDeleteTask,
    toggleSubtask: handleToggleSubtask,
    setFilter: (f) => dispatch(setTaskFilter(f)),
    setSearch: (s) => dispatch(setTaskSearch(s)),
  };
}
