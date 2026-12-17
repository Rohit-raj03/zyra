import { apiClient } from "../../../shared/api/apiClient.js";

/**
 * Service: Persistent Messaging API
 * Layer: features/messages/services/
 */
export const messageService = {
  getChannels: async () => {
    const res = await apiClient.get("/messages/channels");
    return res;
  },

  getSummaries: async () => {
    const res = await apiClient.get("/messages/summaries");
    return res;
  },

  getThread: async (type, targetId) => {
    const res = await apiClient.get("/messages/thread", { type, targetId });
    return res;
  },

  sendMessage: async (payload) => {
    const res = await apiClient.post("/messages", payload);
    return res;
  },

  toggleMute: async (payload) => {
    const res = await apiClient.patch("/messages/mute", payload);
    return res;
  },

  updateMessage: async (id, text) => {
    const res = await apiClient.patch(`/messages/${id}`, { text });
    return res;
  },

  deleteMessage: async (id) => {
    const res = await apiClient.delete(`/messages/${id}`);
    return res;
  },

  toggleReaction: async (id, emoji) => {
    const res = await apiClient.post(`/messages/${id}/reaction`, { emoji });
    return res;
  },

  markRead: async (threadType, targetId) => {
    const res = await apiClient.patch("/messages/read", { threadType, targetId });
    return res;
  },
  createChannel: async (payload) => {
    const res = await apiClient.post("/messages/channels", payload);
    return res;
  },
  updateChannel: async (channelId, payload) => {
    const res = await apiClient.patch(`/messages/channels/${channelId}`, payload);
    return res;
  },
  addChannelMember: async (channelId, memberId, isAdmin = false) => {
    const res = await apiClient.post(`/messages/channels/${channelId}/members`, {
      memberId,
      isAdmin,
    });
    return res;
  },
  removeChannelMember: async (channelId, memberId) => {
    const res = await apiClient.delete(
      `/messages/channels/${channelId}/members/${memberId}`
    );
    return res;
  },
  updateChannelMemberRole: async (channelId, memberId, isAdmin) => {
    const res = await apiClient.patch(
      `/messages/channels/${channelId}/members/${memberId}/role`,
      { isAdmin }
    );
    return res;
  },
};

export default messageService;
