import { apiClient } from "../../../shared/api/apiClient.js";

export const dashboardService = {
  getPersonalSummary: () => apiClient.get("/users/dashboard-summary"),
  searchWorkspace: (q, scope = "personal") =>
    apiClient.get("/users/search", { q, scope }),
};

export default dashboardService;
