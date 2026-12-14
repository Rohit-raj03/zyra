import { apiClient } from "../../../shared/api/apiClient.js";

export const projectService = {
  getProjects: (params, config = {}) => apiClient.get("/projects", params, config),
  getProjectById: (id, config = {}) =>
    apiClient.get(`/projects/${id}`, undefined, config),
  createProject: (data) => apiClient.post("/projects", data),
  updateProject: (id, data) => apiClient.patch(`/projects/${id}`, data),
  deleteProject: (id, reason) =>
    apiClient.delete(`/projects/${id}`, reason ? { reason } : undefined),

  // Project Members
  getProjectMembers: (id, config = {}) =>
    apiClient.get(`/projects/${id}/members`, undefined, config),
  addProjectMember: (id, data) => apiClient.post(`/projects/${id}/members`, data),
  updateProjectMemberRole: (id, userId, data) =>
    apiClient.patch(`/projects/${id}/members/${userId}`, data),
  removeProjectMember: (id, userId) =>
    apiClient.delete(`/projects/${id}/members/${userId}`),
  getEligibleMembers: (id, params, config = {}) =>
    apiClient.get(`/projects/${id}/eligible-members`, params, config),
};

export default projectService;
