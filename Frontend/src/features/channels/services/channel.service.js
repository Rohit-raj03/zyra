import { apiClient } from "../../../shared/api/apiClient.js";

export const channelService = {
  listChannels: async () => apiClient.get("/channels"),

  createChannel: async (payload) => apiClient.post("/channels", payload),

  getChannelDetails: async (channelId) => apiClient.get(`/channels/${channelId}`),

  updateChannel: async (channelId, payload) =>
    apiClient.patch(`/channels/${channelId}`, payload),

  updateSettings: async (channelId, settings) =>
    apiClient.patch(`/channels/${channelId}/settings`, settings),

  deleteChannel: async (channelId) => apiClient.delete(`/channels/${channelId}`),

  addMembers: async (channelId, userIds) =>
    apiClient.post(`/channels/${channelId}/members`, { userIds }),

  removeOrLeaveMember: async (channelId, userId) =>
    apiClient.delete(`/channels/${channelId}/members/${userId}`),

  changeMemberRole: async (channelId, userId, role) =>
    apiClient.patch(`/channels/${channelId}/members/${userId}/role`, { role }),

  getMessages: async (channelId, { before, limit = 30 } = {}) => {
    const params = { limit };
    if (before) params.before = before;
    return apiClient.get(`/channels/${channelId}/messages`, params);
  },

  sendMessage: async (channelId, { text, replyTo, clientTempId }) =>
    apiClient.post(`/channels/${channelId}/messages`, {
      text,
      replyTo,
      clientTempId,
    }),

  deleteMessage: async (channelId, messageId) =>
    apiClient.delete(`/channels/${channelId}/messages/${messageId}`),

  markRead: async (channelId) => apiClient.post(`/channels/${channelId}/read`),

  toggleMute: async (channelId, isMuted) =>
    apiClient.post(`/channels/${channelId}/mute`, { isMuted }),

  requestToJoin: async (channelId) =>
    apiClient.post(`/channels/${channelId}/join-requests`),

  listJoinRequests: async (channelId) =>
    apiClient.get(`/channels/${channelId}/join-requests`),

  approveJoinRequest: async (channelId, requestUserId) =>
    apiClient.post(`/channels/${channelId}/join-requests/${requestUserId}/approve`),

  rejectJoinRequest: async (channelId, requestUserId) =>
    apiClient.post(`/channels/${channelId}/join-requests/${requestUserId}/reject`),

  getAuditLogs: async (channelId) =>
    apiClient.get(`/channels/${channelId}/audit-logs`),

  searchUsers: async (q = "", channelId = null) => {
    const params = { q, scope: "channel" };
    if (channelId) params.channelId = channelId;
    return apiClient.get("/users/search", params);
  },
};

export default channelService;
