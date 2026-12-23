import { apiClient } from "../../../shared/api/apiClient.js";
import { env } from "../../../config/env.js";

export const integrationService = {
  getStatus: async () => {
    return apiClient.get("/integrations/status");
  },

  disconnectGoogleCalendar: async () => {
    return apiClient.post("/auth/google/calendar/disconnect");
  },

  getGoogleCalendarConnectUrl: () => {
    return `${env.API_BASE_URL}/auth/google/calendar/connect`;
  },
};

export default integrationService;
