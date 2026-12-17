import {
  buildPersonalProjectQuery,
  buildPersonalTaskQuery,
} from "../services/policy.service.js";

/**
 * Reusable middleware that attaches strict user-level database query filters
 * (`req.personalScope`) for personal workspace endpoints (Dashboard, Schedule, Tasks, Projects).
 *
 * Scopes:
 * - "mine" / "personal": strictly records where user's ID is present (creator/assignee or owner/manager/member).
 * - "projects" / "accessible": tasks across projects the user belongs to (used by Timeline "My Projects").
 */
export const attachPersonalScope = (req, _res, next) => {
  const rawScope = req.query?.scope;
  const scope =
    typeof rawScope === "string" ? rawScope.trim().toLowerCase() : "";

  const isProjectTasksScope =
    scope === "projects" || scope === "accessible";
  const isPersonalScope =
    scope === "mine" ||
    scope === "personal" ||
    (!isProjectTasksScope && req.user?.role !== "admin");

  req.personalScope = {
    userId: req.user?._id || req.user?.id || null,
    scope,
    isPersonalScope,
    isProjectTasksScope,
    projectQuery: buildPersonalProjectQuery(req.user),
    taskQuery: buildPersonalTaskQuery(req.user),
  };

  next();
};

export default {
  attachPersonalScope,
};
