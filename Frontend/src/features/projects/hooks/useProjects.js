import { useMemo, useEffect, useCallback, useRef } from "react";
import { useSelector, useDispatch } from "react-redux";
import {
  setProjects,
  setLoading,
  setError,
  addProject as addProjectAction,
  updateProject as updateProjectAction,
  deleteProject as deleteProjectAction,
  tagMemberToProject as tagMemberAction,
  untagMemberFromProject as untagMemberAction,
  updateMemberRoleInProject as updateMemberRoleAction,
  setProjectFilter,
  setProjectSearch,
} from "../store/projectSlice.js";
import { projectService } from "../services/project.service.js";
import { showToast, extractErrorMessage } from "../../../shared/utils/toast.js";
import { onSessionReset } from "../../../shared/api/sessionEvents.js";
import {
  awaitWithAbortSignal,
  createAbortError,
  isAbortError,
  normalizeFetchArgs,
} from "../../dashboard/utils/requestCache.js";

// Global cache and request deduplication state for projects
let sharedProjectsList = [];
let hasFetchedProjects = false;
let inFlightProjectsPromise = null;
let inFlightProjectsController = null;
const activeProjectsCallers = new Set();
let lastProjectsFetchTimestamp = 0;
let projectsCacheEpoch = 0;
const PROJECTS_CACHE_TTL_MS = 15000;

export const hasFreshProjectsCache = () =>
  hasFetchedProjects &&
  Date.now() - lastProjectsFetchTimestamp < PROJECTS_CACHE_TTL_MS;

export const clearProjectsCache = () => {
  sharedProjectsList = [];
  hasFetchedProjects = false;
  projectsCacheEpoch += 1;
  inFlightProjectsController?.abort();
  inFlightProjectsController = null;
  inFlightProjectsPromise = null;
  activeProjectsCallers.clear();
  lastProjectsFetchTimestamp = 0;
};

onSessionReset(clearProjectsCache);

export async function fetchProjectsWithCache(
  forceOrOptions = false,
  maybeOptions = {},
  { dispatch, getCurrentProjects } = {}
) {
  const { force, signal } = normalizeFetchArgs(forceOrOptions, maybeOptions);
  if (signal?.aborted) {
    throw createAbortError();
  }

  if (!force && hasFreshProjectsCache()) {
    return typeof getCurrentProjects === "function"
      ? getCurrentProjects()
      : sharedProjectsList;
  }

  if (
    inFlightProjectsPromise &&
    !inFlightProjectsController?.signal.aborted &&
    activeProjectsCallers.size > 0
  ) {
    return awaitWithAbortSignal(
      inFlightProjectsPromise,
      inFlightProjectsController,
      activeProjectsCallers,
      signal
    );
  }

  const controller = new AbortController();
  const requestEpoch = projectsCacheEpoch;
  inFlightProjectsController = controller;

  const promise = (async () => {
    try {
      if (!hasFetchedProjects) {
        dispatch?.(setLoading(true));
      }
      const res = await projectService.getProjects(
        { scope: "mine" },
        { signal: controller.signal }
      );
      if (requestEpoch !== projectsCacheEpoch || controller.signal.aborted) {
        return undefined;
      }
      const serverProjects = res?.projects || res?.data;
      if (Array.isArray(serverProjects)) {
        sharedProjectsList = serverProjects;
        hasFetchedProjects = true;
        lastProjectsFetchTimestamp = Date.now();
        dispatch?.(setProjects(serverProjects));
      }
      return serverProjects;
    } catch (err) {
      if (
        requestEpoch === projectsCacheEpoch &&
        !isAbortError(err, controller.signal)
      ) {
        console.warn("Could not fetch projects from server:", err.message);
        dispatch?.(setError(err.message));
      }
      throw err;
    } finally {
      if (inFlightProjectsController === controller) {
        inFlightProjectsPromise = null;
        inFlightProjectsController = null;
        activeProjectsCallers.clear();
        dispatch?.(setLoading(false));
      }
    }
  })();

  inFlightProjectsPromise = promise;

  return awaitWithAbortSignal(
    promise,
    controller,
    activeProjectsCallers,
    signal
  );
}

/**
 * Feature Hook: useProjects
 * Connects frontend project state to backend REST APIs with live task metrics & member management.
 */
export function useProjects(options = {}) {
  const { autoFetch = true } = options;
  const dispatch = useDispatch();
  const { projects, filter, search, loading, error } = useSelector(
    (state) => state.projects
  );
  const tasks = useSelector((state) => state.tasks?.tasks || []);

  const projectsRef = useRef(projects);
  useEffect(() => {
    projectsRef.current = projects;
  }, [projects]);

  // Fetch projects from server on mount with deduplication and caching
  const fetchProjects = useCallback(
    (forceOrOptions = false, maybeOptions = {}) =>
      fetchProjectsWithCache(forceOrOptions, maybeOptions, {
        dispatch,
        getCurrentProjects: () => projectsRef.current,
      }),
    [dispatch]
  );

  useEffect(() => {
    if (!autoFetch) return undefined;
    const controller = new AbortController();
    fetchProjects(false, { signal: controller.signal }).catch(() => {});
    return () => {
      controller.abort();
    };
  }, [autoFetch, fetchProjects]);

  // Compute linked tasks and completion percentage dynamically for every project
  const enrichedProjects = useMemo(() => {
    return projects.map((p) => {
      const pId = p.id || p._id;
      const projectTasks = tasks.filter(
        (t) => (t.projectId || t.project?._id || t.project) === pId
      );
      const totalTasks =
        projectTasks.length > 0 ? projectTasks.length : p.tasksCount || 0;
      const completedTasks =
        projectTasks.length > 0
          ? projectTasks.filter(
              (t) =>
                t.status === "COMPLETED" ||
                t.status === "Completed" ||
                t.status === "Done"
            ).length
          : p.completedTasksCount || 0;
      const progress =
        totalTasks > 0
          ? Math.round((completedTasks / totalTasks) * 100)
          : p.progress || 0;

      return {
        ...p,
        id: pId,
        _id: pId,
        startDate: p.startDate || p.start_date || p.createdAt,
        dueDate: p.dueDate || p.due_date || p.endDate || p.end_date,
        endDate: p.endDate || p.end_date || p.dueDate || p.due_date,
        tasksCount: totalTasks,
        completedTasksCount: completedTasks,
        progress,
        membersCount: p.members ? p.members.length : 0,
      };
    });
  }, [projects, tasks]);

  const filteredProjects = useMemo(() => {
    return enrichedProjects.filter((p) => {
      const matchesFilter =
        filter === "ALL" ||
        p.status?.toUpperCase() === filter.toUpperCase();

      const q = search.toLowerCase();
      const matchesSearch =
        !search ||
        p.name?.toLowerCase().includes(q) ||
        p.description?.toLowerCase().includes(q) ||
        p.category?.toLowerCase().includes(q) ||
        p.members?.some((m) =>
          (m.name || m.user?.name)?.toLowerCase().includes(q)
        );

      return matchesFilter && matchesSearch;
    });
  }, [enrichedProjects, filter, search]);

  const getProjectById = useCallback(
    (id) => {
      if (!id) return null;
      return (
        enrichedProjects.find(
          (p) =>
            p.id?.toString() === id?.toString() ||
            p._id?.toString() === id?.toString()
        ) || null
      );
    },
    [enrichedProjects]
  );

  const getProjectTasks = useCallback(
    (id) => {
      return tasks.filter(
        (t) => (t.projectId || t.project?._id || t.project) === id
      );
    },
    [tasks]
  );

  const handleAddProject = async (data) => {
    const projectPromise = (async () => {
      const res = await projectService.createProject(data);
      const created = res?.project || res?.data || data;
      dispatch(addProjectAction(created));
      return created;
    })();

    return showToast.promise(projectPromise, {
      loading: "Creating project...",
      success: "Project created.",
      error: (err) => extractErrorMessage(err, "Failed to create project"),
    });
  };

  const handleUpdateProject = async (id, data, options = {}) => {
    if (options.silent) {
      try {
        await projectService.updateProject(id, data);
      } catch (err) {
        console.warn("Could not sync project update:", err.message);
      }
      dispatch(updateProjectAction({ id, ...data }));
      return { id, ...data };
    }

    const updatePromise = (async () => {
      const res = await projectService.updateProject(id, data);
      const updated = res?.project || res?.data || { id, ...data };
      dispatch(updateProjectAction(updated));
      return updated;
    })();

    return showToast.promise(updatePromise, {
      loading: "Updating project...",
      success: "Project updated.",
      error: (err) => extractErrorMessage(err, "Failed to update project"),
    });
  };

  const handleDeleteProject = async (id, reason) => {
    const deletePromise = (async () => {
      await projectService.deleteProject(id, reason);
      dispatch(deleteProjectAction(id));
      return true;
    })();

    return showToast.promise(deletePromise, {
      loading: "Deleting project...",
      success: "Project deleted.",
      error: (err) => extractErrorMessage(err, "Failed to delete project"),
    });
  };

  const handleTagMember = async (
    projectId,
    member,
    projectRole = "Contributor",
    role = "Member",
    tags
  ) => {
    const memberId = member.id || member._id;
    const normalizedTags =
      Array.isArray(tags) && tags.length > 0 ? tags : [projectRole];
    try {
      const res = await projectService.addProjectMember(projectId, {
        userId: memberId,
        role,
        projectRole,
        tags: normalizedTags,
      });
      if (res?.members) {
        dispatch(
          updateProjectAction({
            id: projectId,
            members: res.members,
          })
        );
      } else {
        dispatch(
          tagMemberAction({
            projectId,
            member,
            projectRole,
            role,
            tags: normalizedTags,
          })
        );
      }
    } catch (err) {
      showToast.error(err, "Failed to add member to project");
      throw err;
    }
  };

  const handleUntagMember = async (projectId, memberId) => {
    try {
      const res = await projectService.removeProjectMember(projectId, memberId);
      if (res?.members) {
        dispatch(
          updateProjectAction({
            id: projectId,
            members: res.members,
          })
        );
      } else {
        dispatch(untagMemberAction({ projectId, memberId }));
      }
      return true;
    } catch (err) {
      showToast.error(err, "Failed to remove member from project");
      return false;
    }
  };

  const handleUpdateMemberRole = async (
    projectId,
    memberId,
    role,
    projectRole,
    tags
  ) => {
    try {
      const payload = {
        role,
        projectRole,
        ...(Array.isArray(tags) ? { tags, projectRoles: tags } : {}),
      };
      const res = await projectService.updateProjectMemberRole(
        projectId,
        memberId,
        payload
      );
      if (res?.members) {
        dispatch(
          updateProjectAction({
            id: projectId,
            members: res.members,
          })
        );
      } else {
        dispatch(
          updateMemberRoleAction({ projectId, memberId, role, projectRole, tags })
        );
      }
    } catch (err) {
      showToast.error(err, "Failed to update member role");
      throw err;
    }
  };

  return {
    projects: filteredProjects,
    allProjects: enrichedProjects,
    filter,
    search,
    loading,
    error,
    setFilter: (f) => dispatch(setProjectFilter(f)),
    setSearch: (s) => dispatch(setProjectSearch(s)),
    getProjectById,
    getProjectTasks,
    fetchProjects,
    addProject: handleAddProject,
    updateProject: handleUpdateProject,
    deleteProject: handleDeleteProject,
    tagMemberToProject: handleTagMember,
    untagMemberFromProject: handleUntagMember,
    updateMemberRole: handleUpdateMemberRole,
  };
}
