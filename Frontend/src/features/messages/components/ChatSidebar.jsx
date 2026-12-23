import React, { useState, useEffect, useMemo } from "react";
import {
  Search,
  Hash,
  Megaphone,
  Terminal,
  SlidersHorizontal,
  Plus,
  X,
  Lock,
} from "lucide-react";
import { Avatar } from "../../../shared/components/ui/Avatar.jsx";
import { PresenceIndicator } from "../../../shared/components/ui/PresenceIndicator.jsx";
import { useTeam } from "../../team/hooks/useTeam.js";
import { useAuth } from "../../auth/hooks/useAuth.js";
import { messageService } from "../services/message.service.js";
import { channelService } from "../../channels/services/channel.service.js";
import { isSystemAdmin } from "../../channels/utils/channelPermission.js";
import { showToast } from "../../../shared/utils/toast.js";
import {
  usePresence,
  setPresenceSnapshot,
} from "../../../shared/hooks/usePresence.js";
import {
  emitSocketEvent,
  onSocketEvent,
} from "../../../shared/services/socket.service.js";
import { SOCKET_EVENTS } from "../../../shared/constants/socketEvents.js";
import {
  useChatSummaries,
  setChatSummaries,
  setActiveDmUserId,
  setActiveChannelId,
  markConversationReadLocal,
  markChannelReadLocal,
} from "../store/chatMetaStore.js";

const getChannelIcon = (name = "") => {
  const lower = String(name).toLowerCase();
  if (lower.includes("announce")) return Megaphone;
  if (lower.includes("dev")) return Terminal;
  return Hash;
};

const formatSidebarTime = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, "0");
  const suffix = hours >= 12 ? "pm" : "am";
  hours = hours % 12 || 12;
  return `${hours}:${minutes} ${suffix}`;
};

/**
 * Feature Component: ChatSidebar
 * Layer: features/messages/components/
 * Responsibility: Displays persisted server channels at the top and live team members sorted by recent messages.
 */
export const ChatSidebar = ({ activeChat, onSelectChat }) => {
  const { user: currentUser } = useAuth();
  const currentUserId = String(currentUser?._id || currentUser?.id || "");
  const isSysAdmin = isSystemAdmin(currentUser);
  const [search, setSearch] = useState("");
  const [onlineOnly, setOnlineOnly] = useState(false);
  const [channels, setChannels] = useState([]);
  const [showCreateChannel, setShowCreateChannel] = useState(false);
  const [newChannelName, setNewChannelName] = useState("");
  const [newChannelDesc, setNewChannelDesc] = useState("");
  const [creatingChannel, setCreatingChannel] = useState(false);
  const { members = [] } = useTeam();
  const { isUserOnline, getUserStatus } = usePresence();
  const { summaries, channelSummaries, totalUnreadChannels } =
    useChatSummaries();

  const visibleUnreadDms = useMemo(
    () =>
      members.reduce(
        (sum, m) => sum + (summaries[String(m.id || m._id)]?.unreadCount || 0),
        0,
      ),
    [members, summaries],
  );

  const totalUnreadMessages = visibleUnreadDms + totalUnreadChannels;

  useEffect(() => {
    emitSocketEvent(SOCKET_EVENTS.PRESENCE_LIST, (res) => {
      if (res?.ok && Array.isArray(res.users)) {
        setPresenceSnapshot(res.users);
      }
    });
    messageService
      .getSummaries()
      .then((res) => {
        if (res?.summaries || res?.channelSummaries) {
          setChatSummaries({
            summaries: res.summaries || {},
            channelSummaries: res.channelSummaries || {},
          });
        }
      })
      .catch(() => {});
    return () => {
      setActiveDmUserId(null);
      setActiveChannelId(null);
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    channelService
      .listChannels()
      .then((res) => {
        if (!mounted) return;
        const list = Array.isArray(res?.channels) ? res.channels : [];
        setChannels(list);
      })
      .catch(() => {
        messageService
          .getChannels()
          .then((res) => {
            if (!mounted) return;
            const list = Array.isArray(res?.channels) ? res.channels : [];
            setChannels(list);
          })
          .catch(() => {});
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const sortChannels = (list) =>
      [...list].sort((a, b) => {
        const aMem = Boolean(a.isMember);
        const bMem = Boolean(b.isMember);
        if (aMem !== bMem) return aMem ? -1 : 1;
        return new Date(b.lastMessageAt || 0) - new Date(a.lastMessageAt || 0);
      });

    const unsubs = [
      onSocketEvent(SOCKET_EVENTS.CHANNEL_UPDATED, ({ channel }) => {
        if (!channel?.id) return;
        setChannels((prev) => {
          const exists = prev.some((c) => String(c.id || c._id) === String(channel.id));
          if (exists) {
            return sortChannels(
              prev.map((c) =>
                String(c.id || c._id) === String(channel.id) ? { ...c, ...channel } : c,
              ),
            );
          }
          return sortChannels([...prev, channel]);
        });
      }),
      onSocketEvent(SOCKET_EVENTS.CHANNEL_DELETED, ({ channelId }) => {
        setChannels((prev) =>
          prev.filter((c) => String(c.id || c._id) !== String(channelId)),
        );
      }),
      onSocketEvent(SOCKET_EVENTS.CHANNEL_MEMBER_ADDED, ({ channelId, userId }) => {
        if (String(userId) !== currentUserId) return;
        setChannels((prev) =>
          sortChannels(
            prev.map((c) =>
              String(c.id || c._id) === String(channelId)
                ? { ...c, isMember: true, myRole: c.myRole || "member", hasPendingRequest: false }
                : c,
            ),
          ),
        );
      }),
      onSocketEvent(SOCKET_EVENTS.CHANNEL_MEMBER_REMOVED, ({ channelId, userId }) => {
        if (String(userId) !== currentUserId) return;
        setChannels((prev) =>
          sortChannels(
            prev.map((c) =>
              String(c.id || c._id) === String(channelId)
                ? { ...c, isMember: false, myRole: null }
                : c,
            ),
          ),
        );
      }),
    ];
    return () => unsubs.forEach((fn) => fn?.());
  }, [currentUserId]);

  const handleCreateChannel = async (e) => {
    e.preventDefault();
    const trimmed = newChannelName.trim();
    if (trimmed.length < 2) {
      showToast.error("Channel name must be at least 2 characters.");
      return;
    }
    setCreatingChannel(true);
    try {
      const res = await messageService.createChannel({
        name: trimmed,
        description: newChannelDesc.trim(),
      });
      if (res?.channel) {
        setChannels((prev) => {
          const exists = prev.some((c) => String(c.id) === String(res.channel.id));
          return exists
            ? prev.map((c) => (String(c.id) === String(res.channel.id) ? res.channel : c))
            : [...prev, res.channel];
        });
        setNewChannelName("");
        setNewChannelDesc("");
        setShowCreateChannel(false);
        handleSelectChannel(res.channel);
        showToast.success(`Channel #${res.channel.name} created.`);
      }
    } catch (err) {
      showToast.error(err, "Failed to create channel.");
    } finally {
      setCreatingChannel(false);
    }
  };

  const filteredChannels = channels.filter((c) =>
    c.name?.toLowerCase().includes(search.toLowerCase()),
  );

  const isSearching = search.trim().length > 0;

  const sortedFilteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = members.filter((m) => {
      const memberId = String(m.id || m._id);
      if (onlineOnly && !isUserOnline(memberId)) return false;
      if (!q) {
        return Boolean(summaries[memberId]?.lastMessageAt);
      }
      return (
        m.name?.toLowerCase().includes(q) ||
        m.role?.toLowerCase().includes(q) ||
        m.email?.toLowerCase().includes(q)
      );
    });

    return [...filtered].sort((a, b) => {
      const idA = String(a.id || a._id);
      const idB = String(b.id || b._id);
      const tsA = summaries[idA]?.lastMessageAt
        ? new Date(summaries[idA].lastMessageAt).getTime()
        : 0;
      const tsB = summaries[idB]?.lastMessageAt
        ? new Date(summaries[idB].lastMessageAt).getTime()
        : 0;
      if (tsA !== tsB) return tsB - tsA;
      return String(a.name || "").localeCompare(String(b.name || ""));
    });
  }, [members, search, onlineOnly, isUserOnline, summaries]);

  const handleSelectChannel = (channel) => {
    const chId = String(channel.id || channel._id);
    setActiveChannelId(chId);
    markChannelReadLocal(chId);
    onSelectChat({ ...channel, channelType: channel.type || "group", type: "channel" });
  };

  const handleSelectMember = (member) => {
    const memberId = member.id || member._id;
    setActiveDmUserId(memberId);
    markConversationReadLocal(memberId);
    onSelectChat({
      type: "dm",
      id: memberId,
      name: member.name,
      role: member.jobTitle || member.role || "Member",
      systemRole: member.role || "Member",
      email: member.email,
      timezone: member.timezone || "",
      avatar: member.avatar,
      status: member.status || "active",
    });
  };

  return (
    <div className="w-full md:w-80 bg-white rounded-2xl border border-border-default flex flex-col h-full overflow-hidden shadow-2xs">
      <div className="p-4 border-b border-slate-100">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-[20px] font-bold text-slate-900 tracking-tight">
            Messages
          </h3>
          <span className="px-2.5 py-0.5 rounded-full bg-primary text-white text-[11px] font-bold">
            {totalUnreadMessages}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              size={15}
            />
            <input
              type="text"
              placeholder="Search members, channels..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-[#F8FAFC] text-xs font-medium rounded-xl border border-border-default focus:border-primary focus:bg-white focus:outline-none transition-all placeholder:text-slate-400"
            />
          </div>
          <button
            type="button"
            onClick={() => setOnlineOnly((prev) => !prev)}
            title={
              onlineOnly ? "Showing online members" : "Filter online members"
            }
            className={`p-2 rounded-xl border transition-colors cursor-pointer ${
              onlineOnly
                ? "bg-primary-light border-primary-subtle text-primary"
                : "bg-white border-border-default text-slate-500 hover:bg-slate-50"
            }`}
          >
            <SlidersHorizontal size={15} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-5 thin-scrollbar">
        <div>
          <div className="flex items-center justify-between px-2.5 mb-1.5 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
            <span>Channels</span>
            <button
              type="button"
              onClick={() => setShowCreateChannel((prev) => !prev)}
              title="Create channel"
              className="p-1 rounded-md text-slate-400 hover:text-primary hover:bg-slate-100 transition-colors cursor-pointer"
            >
              {showCreateChannel ? <X size={13} /> : <Plus size={13} />}
            </button>
          </div>
          {showCreateChannel && (
            <form
              onSubmit={handleCreateChannel}
              className="mb-2.5 p-2.5 rounded-xl bg-[#F8FAFC] border border-border-default space-y-2"
            >
              <input
                type="text"
                placeholder="Channel name (e.g. design-sync)"
                value={newChannelName}
                onChange={(e) => setNewChannelName(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-white rounded-lg border border-border-default focus:border-primary focus:outline-none"
                disabled={creatingChannel}
                autoFocus
              />
              <input
                type="text"
                placeholder="Description (optional)"
                value={newChannelDesc}
                onChange={(e) => setNewChannelDesc(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-white rounded-lg border border-border-default focus:border-primary focus:outline-none"
                disabled={creatingChannel}
              />
              <div className="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowCreateChannel(false)}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-medium text-slate-500 hover:bg-slate-200/60 cursor-pointer"
                  disabled={creatingChannel}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingChannel || newChannelName.trim().length < 2}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-primary text-white hover:bg-primary-hover disabled:opacity-50 cursor-pointer"
                >
                  {creatingChannel ? "Creating..." : "Create"}
                </button>
              </div>
            </form>
          )}
          <div className="space-y-0.5">
            {filteredChannels.map((c) => {
              const Icon = getChannelIcon(c.name);
              const isSelected = activeChat?.id === c.id;
              const isLocked = c.isMember === false && !isSysAdmin;
              const showAdminBadge = c.isMember === false && isSysAdmin;
              const chUnread = !isLocked ? channelSummaries[String(c.id)]?.unreadCount || 0 : 0;
              return (
                <button
                  key={c.id}
                  type="button"
                  disabled={isLocked}
                  onClick={() => {
                    if (isLocked) return;
                    handleSelectChannel(c);
                  }}
                  title={isLocked ? "You are not a member of this channel" : undefined}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
                    isLocked
                      ? "text-slate-400 opacity-65 cursor-not-allowed border border-transparent"
                      : isSelected
                      ? "bg-primary-light text-primary-hover border border-primary-subtle cursor-pointer"
                      : "text-slate-700 hover:bg-slate-50 border border-transparent cursor-pointer"
                  }`}
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <Icon
                      size={15}
                      className={
                        isSelected
                          ? "text-primary"
                          : isLocked
                          ? "text-slate-300"
                          : "text-slate-400"
                      }
                    />
                    <span className={`truncate ${isLocked ? "text-slate-500" : ""}`}>
                      {c.name}
                    </span>
                  </div>
                  {isLocked ? (
                    <Lock
                      size={13}
                      className="text-slate-400 shrink-0"
                      title="You are not a member of this channel"
                    />
                  ) : showAdminBadge ? (
                    <span className="px-1.5 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200 text-[9px] font-bold shrink-0">
                      Admin
                    </span>
                  ) : chUnread > 0 ? (
                    <span className="min-w-4.5 h-4.5 px-1.5 rounded-full bg-primary text-white text-[10px] font-bold inline-flex items-center justify-center shrink-0">
                      {chUnread}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between px-2.5 mb-1.5 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
            <span>
              {isSearching ? "Search Results" : "Recent Chats"} (
              {sortedFilteredMembers.length})
            </span>
          </div>
          <div className="space-y-1">
            {sortedFilteredMembers.length > 0 ? (
              sortedFilteredMembers.map((member) => {
                const memberId = String(member.id || member._id);
                const isSelected = activeChat?.id === memberId;
                const status = getUserStatus(memberId);
                const meta = summaries[memberId];
                const unreadCount = meta?.unreadCount || 0;
                const previewText = meta?.lastMessage
                  ? `${meta.isMe ? "You: " : ""}${meta.lastMessage}`
                  : member.jobTitle || member.email;
                const timeLabel = formatSidebarTime(meta?.lastMessageAt);

                return (
                  <button
                    key={memberId}
                    onClick={() => handleSelectMember(member)}
                    className={`w-full flex items-start gap-3 p-2.5 rounded-xl transition-all text-left cursor-pointer ${
                      isSelected
                        ? "bg-primary-light border border-primary-subtle"
                        : "hover:bg-slate-50 border border-transparent"
                    }`}
                  >
                    <div className="relative shrink-0 mt-0.5">
                      <Avatar
                        src={member.avatar}
                        name={member.name}
                        size="sm"
                      />
                      <PresenceIndicator
                        status={status}
                        size="xs"
                        withRing
                        className="absolute -bottom-0.5 -right-0.5"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <h5 className="font-semibold text-xs text-slate-900 truncate">
                          {member.name}
                        </h5>
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {timeLabel || member.role}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <p
                          className={`text-[11px] truncate ${
                            unreadCount > 0
                              ? "font-semibold text-slate-800"
                              : "text-slate-500"
                          }`}
                        >
                          {previewText}
                        </p>
                        {unreadCount > 0 && (
                          <span className="min-w-4.5 h-4.5 px-1.5 rounded-full bg-primary text-white text-[10px] font-bold inline-flex items-center justify-center shrink-0">
                            {unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            ) : (
              <div className="p-4 text-center text-xs text-slate-400 bg-slate-50 rounded-xl">
                {isSearching
                  ? "No team members found."
                  : "No recent chats yet. Search a teammate above to start messaging."}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ChatSidebar;
