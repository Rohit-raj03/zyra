import { apiClient } from "../../../shared/api/apiClient.js";

export const dashboardService = {
  getPersonalSummary: (config = {}) =>
    apiClient.get("/users/dashboard-summary", undefined, config),
  searchWorkspace: (q, scope = "personal", config = {}) =>
    apiClient.get("/users/search", { q, scope }, config),
};

export default dashboardService;
