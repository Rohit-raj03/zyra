import { apiClient } from "../../../shared/api/apiClient.js";

export const meetingService = {
  getMeetings: async (params = {}, config = {}) =>
    apiClient.get("/meetings", params, config),
  createMeeting: async (payload) => apiClient.post("/meetings", payload),
  updateMeeting: async (id, payload) => apiClient.patch(`/meetings/${id}`, payload),
  deleteMeeting: async (id) => apiClient.delete(`/meetings/${id}`),
  startDirectCall: async (calleeId) =>
    apiClient.post("/meetings/direct-call", { calleeId }),
};

export default meetingService;
