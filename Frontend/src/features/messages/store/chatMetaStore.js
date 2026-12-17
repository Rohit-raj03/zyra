import { useEffect, useState } from "react";
import { onSessionReset } from "../../../shared/api/sessionEvents.js";

let dmSummariesMap = {}; // { [userId]: { lastMessage, lastMessageAt, isMe, unreadCount } }
let channelSummariesMap = {}; // { [channelId]: { lastMessage, lastMessageAt, isMe, unreadCount } }
let activeDmUserId = null;
let activeChannelId = null;
const listeners = new Set();

const notify = () => {
  const snapshot = {
    summaries: { ...dmSummariesMap },
    channelSummaries: { ...channelSummariesMap },
  };
  listeners.forEach((fn) => {
    try {
      fn(snapshot);
    } catch {
      // Ignore listener errors
    }
  });
};

export const setChatSummaries = ({ summaries = {}, channelSummaries = {} } = {}) => {
  dmSummariesMap = { ...(summaries || {}) };
  channelSummariesMap = { ...(channelSummaries || {}) };
  notify();
};

export const setActiveDmUserId = (userId) => {
  activeDmUserId = userId ? String(userId) : null;
  if (activeDmUserId) activeChannelId = null;
};

export const setActiveChannelId = (channelId) => {
  activeChannelId = channelId ? String(channelId) : null;
  if (activeChannelId) activeDmUserId = null;
};

export const markConversationReadLocal = (userId) => {
  if (!userId) return;
  const key = String(userId);
  if (dmSummariesMap[key] && dmSummariesMap[key].unreadCount > 0) {
    dmSummariesMap = {
      ...dmSummariesMap,
      [key]: { ...dmSummariesMap[key], unreadCount: 0 },
    };
    notify();
  }
};

export const markChannelReadLocal = (channelId) => {
  if (!channelId) return;
  const key = String(channelId);
  if (channelSummariesMap[key] && channelSummariesMap[key].unreadCount > 0) {
    channelSummariesMap = {
      ...channelSummariesMap,
      [key]: { ...channelSummariesMap[key], unreadCount: 0 },
    };
    notify();
  }
};

export const handleIncomingMessageSummary = (msg) => {
  if (!msg) return;

  if (msg.threadType === "channel") {
    const chId = String(msg.targetId || "");
    if (!chId) return;
    const prev = channelSummariesMap[chId] || { unreadCount: 0 };
    const isCurrentlyOpen = activeChannelId && String(activeChannelId) === chId;
    const shouldIncrement = !msg.isMe && !isCurrentlyOpen;

    channelSummariesMap = {
      ...channelSummariesMap,
      [chId]: {
        lastMessage: msg.isDeleted ? "This message was deleted" : msg.text,
        lastMessageAt: msg.createdAt || new Date().toISOString(),
        isMe: Boolean(msg.isMe),
        unreadCount: shouldIncrement ? (prev.unreadCount || 0) + 1 : 0,
      },
    };
    notify();
    return;
  }

  if (msg.threadType === "dm") {
    const otherId = String(msg.targetId || msg.senderId || "");
    if (!otherId) return;

    const prev = dmSummariesMap[otherId] || { unreadCount: 0 };
    const isCurrentlyOpen = activeDmUserId && String(activeDmUserId) === otherId;
    const shouldIncrementUnread = !msg.isMe && !isCurrentlyOpen;

    dmSummariesMap = {
      ...dmSummariesMap,
      [otherId]: {
        lastMessage: msg.isDeleted ? "This message was deleted" : msg.text,
        lastMessageAt: msg.createdAt || new Date().toISOString(),
        isMe: Boolean(msg.isMe),
        unreadCount: shouldIncrementUnread ? (prev.unreadCount || 0) + 1 : 0,
      },
    };
    notify();
  }
};

export const handleIncomingDmSummary = handleIncomingMessageSummary;

onSessionReset(() => {
  dmSummariesMap = {};
  channelSummariesMap = {};
  activeDmUserId = null;
  activeChannelId = null;
  notify();
});

export const useChatSummaries = () => {
  const [state, setState] = useState(() => ({
    summaries: { ...dmSummariesMap },
    channelSummaries: { ...channelSummariesMap },
  }));

  useEffect(() => {
    listeners.add(setState);
    setState({
      summaries: { ...dmSummariesMap },
      channelSummaries: { ...channelSummariesMap },
    });
    return () => {
      listeners.delete(setState);
    };
  }, []);

  const totalUnreadDms = Object.values(state.summaries).reduce(
    (sum, item) => sum + (item?.unreadCount || 0),
    0,
  );
  const totalUnreadChannels = Object.values(state.channelSummaries).reduce(
    (sum, item) => sum + (item?.unreadCount || 0),
    0,
  );

  return {
    summaries: state.summaries,
    channelSummaries: state.channelSummaries,
    totalUnreadDms,
    totalUnreadChannels,
    totalUnreadCount: totalUnreadDms + totalUnreadChannels,
  };
};

export default useChatSummaries;
