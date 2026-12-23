import React, {
  useState,
  useEffect,
  useCallback,
  useRef,
  useMemo,
} from "react";
import {
  Send,
  MoreVertical,
  FileText,
  ExternalLink,
  ArrowLeft,
  MessageSquare,
  Phone,
  Video,
  Search,
  Pin,
  CheckCheck,
  Smile,
  Paperclip,
  Pencil,
  Trash2,
  Check,
  X,
  MoreHorizontal,
  Lock,
  Shield,
  Users,
  UserPlus,
} from "lucide-react";
import { Avatar } from "../../../shared/components/ui/Avatar.jsx";
import { PresenceIndicator } from "../../../shared/components/ui/PresenceIndicator.jsx";
import { messageService } from "../services/message.service.js";
import { useAuth } from "../../auth/hooks/useAuth.js";
import { channelService } from "../../channels/services/channel.service.js";
import { isSystemAdmin } from "../../channels/utils/channelPermission.js";
import { showToast } from "../../../shared/utils/toast.js";
import { isSafeHttpUrl } from "../../../shared/utils/isSafeHttpUrl.js";
import { useSocketEvent } from "../../../shared/hooks/useSocket.js";
import { emitSocketEvent } from "../../../shared/services/socket.service.js";
import { SOCKET_EVENTS } from "../../../shared/constants/socketEvents.js";
import { usePresence } from "../../../shared/hooks/usePresence.js";

const QUICK_EMOJIS = ["👍", "👎", "❤️", "😂", "🎉", "🔥"];
const GROUP_WINDOW_MS = 5 * 60 * 1000;

const getDateKey = (isoOrDate) => {
  const d = isoOrDate ? new Date(isoOrDate) : new Date();
  if (Number.isNaN(d.getTime())) return "Today";
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

const formatDateLabel = (isoOrDate) => {
  const d = isoOrDate ? new Date(isoOrDate) : new Date();
  if (Number.isNaN(d.getTime())) return "Today";

  const now = new Date();
  const todayKey = getDateKey(now);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdayKey = getDateKey(yesterday);

  const key = getDateKey(d);
  if (key === todayKey) return "Today";
  if (key === yesterdayKey) return "Yesterday";
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};

const formatShortTime = (isoOrDate, fallbackTime) => {
  if (!isoOrDate) {
    return String(fallbackTime || "")
      .replace(/^0(\d:)/, "$1")
      .toLowerCase();
  }
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) {
    return String(fallbackTime || "")
      .replace(/^0(\d:)/, "$1")
      .toLowerCase();
  }
  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, "0");
  const suffix = hours >= 12 ? "pm" : "am";
  hours = hours % 12 || 12;
  return `${hours}:${minutes} ${suffix}`;
};

/**
 * Feature Component: ChatWindow
 * Layer: features/messages/components/
 * Responsibility: Server-persisted channel & direct message conversation stream with real-time Socket.IO sync.
 */
export const ChatWindow = ({
  activeChat,
  isVisible = true,
  onToggleProfile,
  onBack,
  onThreadMetaLoaded,
}) => {
  const { user: currentUser } = useAuth();
  const [inputText, setInputText] = useState("");
  const [requestedChannelIds, setRequestedChannelIds] = useState(() => new Set());
  const [messages, setMessages] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [typingUser, setTypingUser] = useState(null);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editingText, setEditingText] = useState("");
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [openMenuId, setOpenMenuId] = useState(null);
  const [openReactionId, setOpenReactionId] = useState(null);
  const typingTimeoutRef = useRef(null);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);
  const { getUserStatus } = usePresence();

  const threadType = activeChat?.type === "dm" ? "dm" : "channel";
  const targetId = activeChat?.id;

  const handleIncomingMessage = useCallback(
    (incoming) => {
      if (!incoming || !targetId) return;
      if (incoming.threadType !== threadType) return;
      const matchesTarget = String(incoming.targetId) === String(targetId);
      const matchesDmSender =
        threadType === "dm" &&
        !incoming.isMe &&
        String(incoming.senderId) === String(targetId);
      if (!matchesTarget && !matchesDmSender) return;
      setMessages((prev) => {
        const msgId = String(incoming.id || incoming._id);
        if (prev.some((m) => String(m.id || m._id) === msgId)) return prev;
        return [...prev, incoming];
      });
      const isTabActive =
        typeof document === "undefined" ||
        document.visibilityState === "visible";
      const isWindowOpen =
        isVisible ||
        (typeof window !== "undefined" && window.innerWidth >= 768);

      if (
        threadType === "dm" &&
        !incoming.isMe &&
        isTabActive &&
        isWindowOpen
      ) {
        messageService.markRead("dm", targetId).catch(() => {});
      }
    },
    [threadType, targetId],
  );

  const handleTypingStart = useCallback(
    (payload) => {
      if (!payload || !targetId) return;
      if (threadType === "dm" && String(payload.userId) === String(targetId)) {
        setTypingUser(payload.userName || "Typing");
      } else if (
        threadType === "channel" &&
        String(payload.channelId) === String(targetId)
      ) {
        setTypingUser(payload.userName || "Someone");
      }
    },
    [threadType, targetId],
  );

  const handleTypingStop = useCallback(() => {
    setTypingUser(null);
  }, []);

  useSocketEvent(SOCKET_EVENTS.MESSAGE_NEW, handleIncomingMessage);

  const handleMessageUpdated = useCallback(
    (updated) => {
      if (!updated || !targetId) return;
      if (updated.threadType !== threadType) return;
      const matchesTarget = String(updated.targetId) === String(targetId);
      const matchesDmSender =
        threadType === "dm" &&
        !updated.isMe &&
        String(updated.senderId) === String(targetId);
      if (!matchesTarget && !matchesDmSender) return;
      const updatedId = String(updated.id || updated._id);
      setMessages((prev) =>
        prev.map((m) =>
          String(m.id || m._id) === updatedId
            ? {
                ...m,
                text: updated.text,
                isEdited: true,
                editedAt: updated.editedAt,
              }
            : m,
        ),
      );
    },
    [threadType, targetId],
  );

  const handleMessageDeleted = useCallback(
    (payload) => {
      if (!payload?.id || !targetId) return;
      const targetKey = String(payload.id);
      setMessages((prev) =>
        prev.map((m) =>
          String(m.id || m._id) === targetKey
            ? {
                ...m,
                isDeleted: true,
                text: payload.text || "This message was deleted",
                attachment: null,
              }
            : m,
        ),
      );
    },
    [targetId],
  );

  useSocketEvent(SOCKET_EVENTS.MESSAGE_UPDATED, handleMessageUpdated);
  useSocketEvent(SOCKET_EVENTS.MESSAGE_DELETED, handleMessageDeleted);

  const handleMessageReaction = useCallback(
    (payload) => {
      if (!payload?.id || !targetId) return;
      const targetKey = String(payload.id);
      setMessages((prev) =>
        prev.map((m) =>
          String(m.id || m._id) === targetKey
            ? {
                ...m,
                reactions: Array.isArray(payload.reactions)
                  ? payload.reactions
                  : [],
              }
            : m,
        ),
      );
    },
    [targetId],
  );

  useSocketEvent(SOCKET_EVENTS.MESSAGE_REACTION, handleMessageReaction);

  const handleMessageDelivered = useCallback(
    (payload) => {
      if (!payload || !targetId || threadType !== "dm") return;
      if (String(payload.targetId) !== String(targetId)) return;
      const ts = payload.deliveredAt || new Date().toISOString();
      setMessages((prev) =>
        prev.map((m) =>
          m.isMe && !m.deliveredAt ? { ...m, deliveredAt: ts } : m,
        ),
      );
    },
    [threadType, targetId],
  );

  const handleMessageRead = useCallback(
    (payload) => {
      if (!payload || !targetId || threadType !== "dm") return;
      if (String(payload.targetId) !== String(targetId)) return;
      const ts = payload.readAt || new Date().toISOString();
      setMessages((prev) =>
        prev.map((m) =>
          m.isMe
            ? { ...m, deliveredAt: m.deliveredAt || ts, readAt: m.readAt || ts }
            : m,
        ),
      );
    },
    [threadType, targetId],
  );

  useSocketEvent(SOCKET_EVENTS.MESSAGE_DELIVERED, handleMessageDelivered);
  useSocketEvent(SOCKET_EVENTS.MESSAGE_READ, handleMessageRead);
  useSocketEvent(SOCKET_EVENTS.TYPING_START, handleTypingStart);
  useSocketEvent(SOCKET_EVENTS.TYPING_STOP, handleTypingStop);

  useEffect(() => {
    setTypingUser(null);
    setShowEmojiPicker(false);
    if (!targetId) {
      setMessages([]);
      return;
    }

    let mounted = true;
    setIsLoading(true);
    messageService
      .getThread(threadType, targetId)
      .then((res) => {
        if (!mounted) return;
        setMessages(Array.isArray(res?.messages) ? res.messages : []);
        onThreadMetaLoaded?.({
          sharedFiles: Array.isArray(res?.sharedFiles) ? res.sharedFiles : [],
          muted: Boolean(res?.muted),
        });
      })
      .catch(() => {
        if (mounted) setMessages([]);
      })
      .finally(() => {
        if (mounted) setIsLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [threadType, targetId, onThreadMetaLoaded]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, typingUser]);

  useEffect(() => {
    if (threadType !== "dm" || !targetId) return undefined;
    const markIfVisible = () => {
      const isTabActive =
        typeof document === "undefined" ||
        document.visibilityState === "visible";
      const isWindowOpen =
        isVisible ||
        (typeof window !== "undefined" && window.innerWidth >= 768);
      if (isTabActive && isWindowOpen) {
        messageService.markRead("dm", targetId).catch(() => {});
      }
    };
    window.addEventListener("focus", markIfVisible);
    document.addEventListener("visibilitychange", markIfVisible);
    return () => {
      window.removeEventListener("focus", markIfVisible);
      document.removeEventListener("visibilitychange", markIfVisible);
    };
  }, [threadType, targetId, isVisible]);

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    };
  }, []);

  const handleInputChange = (e) => {
    const val = e.target.value;
    setInputText(val);
    if (!targetId) return;

    const payload =
      threadType === "dm" ? { receiverId: targetId } : { channelId: targetId };
    emitSocketEvent(SOCKET_EVENTS.TYPING_START, payload);

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      emitSocketEvent(SOCKET_EVENTS.TYPING_STOP, payload);
    }, 1500);
  };

  const handleAppendEmoji = (emoji) => {
    setInputText((prev) => `${prev}${emoji}`);
    setShowEmojiPicker(false);
    inputRef.current?.focus();
  };

  const handleStartEdit = (msg) => {
    setEditingId(String(msg.id || msg._id));
    setEditingText(msg.text || "");
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setEditingText("");
  };

  const handleSaveEdit = async (msgId) => {
    const trimmed = editingText.trim();
    if (!trimmed || isSavingEdit) return;
    setIsSavingEdit(true);
    try {
      const res = await messageService.updateMessage(msgId, trimmed);
      if (res?.message) {
        setMessages((prev) =>
          prev.map((m) =>
            String(m.id || m._id) === String(msgId)
              ? {
                  ...m,
                  text: res.message.text,
                  isEdited: true,
                  editedAt: res.message.editedAt,
                }
              : m,
          ),
        );
      }
      setEditingId(null);
      setEditingText("");
    } catch (err) {
      showToast.error(err, "Failed to update message.");
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleDeleteMessage = async (msgId) => {
    setOpenMenuId(null);
    try {
      await messageService.deleteMessage(msgId);
      setMessages((prev) =>
        prev.map((m) =>
          String(m.id || m._id) === String(msgId)
            ? {
                ...m,
                isDeleted: true,
                text: "This message was deleted",
                attachment: null,
                reactions: [],
              }
            : m,
        ),
      );
    } catch (err) {
      showToast.error(err, "Failed to delete message.");
    }
  };

  const handleToggleReaction = async (msgId, emoji) => {
    setOpenReactionId(null);
    try {
      const res = await messageService.toggleReaction(msgId, emoji);
      if (Array.isArray(res?.reactions)) {
        setMessages((prev) =>
          prev.map((m) =>
            String(m.id || m._id) === String(msgId)
              ? { ...m, reactions: res.reactions }
              : m,
          ),
        );
      }
    } catch (err) {
      showToast.error(err, "Failed to react to message.");
    }
  };

  const handleSend = async (e) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed || !targetId || isSending) return;

    setIsSending(true);
    try {
      const res = await messageService.sendMessage({
        threadType,
        targetId,
        text: trimmed,
      });
      if (res?.message) {
        setMessages((prev) => {
          const msgId = String(res.message.id || res.message._id);
          if (prev.some((m) => String(m.id || m._id) === msgId)) return prev;
          return [...prev, res.message];
        });
      }
      setInputText("");
      setShowEmojiPicker(false);
      emitSocketEvent(
        SOCKET_EVENTS.TYPING_STOP,
        threadType === "dm"
          ? { receiverId: targetId }
          : { channelId: targetId },
      );
    } catch (err) {
      showToast.error(err, "Failed to send message.");
    } finally {
      setIsSending(false);
    }
  };

  const annotatedMessages = useMemo(() => {
    return messages.map((msg, idx) => {
      const prev = idx > 0 ? messages[idx - 1] : null;
      const next = idx < messages.length - 1 ? messages[idx + 1] : null;

      const curDateKey = getDateKey(msg.createdAt);
      const prevDateKey = prev ? getDateKey(prev.createdAt) : null;
      const showDateDivider = idx === 0 || curDateKey !== prevDateKey;

      const curSender = String(msg.senderId || (msg.isMe ? "me" : "other"));
      const prevSender = prev
        ? String(prev.senderId || (prev.isMe ? "me" : "other"))
        : null;
      const nextSender = next
        ? String(next.senderId || (next.isMe ? "me" : "other"))
        : null;

      const curTs = msg.createdAt ? new Date(msg.createdAt).getTime() : 0;
      const prevTs = prev?.createdAt ? new Date(prev.createdAt).getTime() : 0;
      const nextTs = next?.createdAt ? new Date(next.createdAt).getTime() : 0;

      const isGroupedWithPrev =
        !showDateDivider &&
        prev &&
        curSender === prevSender &&
        (!curTs || !prevTs || curTs - prevTs <= GROUP_WINDOW_MS);

      const isGroupedWithNext =
        next &&
        getDateKey(next.createdAt) === curDateKey &&
        curSender === nextSender &&
        (!curTs || !nextTs || nextTs - curTs <= GROUP_WINDOW_MS);

      return {
        ...msg,
        showDateDivider,
        dateLabel: showDateDivider ? formatDateLabel(msg.createdAt) : null,
        isFirstInGroup: !isGroupedWithPrev,
        isLastInGroup: !isGroupedWithNext,
        displayTime: formatShortTime(msg.createdAt, msg.time),
      };
    });
  }, [messages]);

  if (!activeChat) {
    const handleStartGoogleMeet = (kind) => {
      window.open(
        "https://meet.google.com/new",
        "_blank",
        "noopener,noreferrer",
      );
      showToast.info(`Opening Google Meet for ${kind} call...`);
    };

    return (
      <div className="flex-1 bg-white rounded-2xl border border-border-default flex flex-col items-center justify-center h-full p-8 text-center">
        <div className="w-12 h-12 rounded-2xl bg-[#eff6ff] text-primary flex items-center justify-center mb-3">
          <MessageSquare size={22} />
        </div>
        <h4 className="text-sm font-bold text-slate-800">
          Select a conversation
        </h4>
        <p className="text-xs text-slate-400 mt-1 max-w-xs">
          Choose a channel or team member from the sidebar to load persisted
          messages.
        </p>
      </div>
    );
  }

  const title = activeChat.name;
  const subtitle =
    activeChat.description ||
    activeChat.role ||
    (threadType === "channel" ? "Public Channel" : "Direct Message");
  const userStatus = threadType === "dm" ? getUserStatus(targetId) : "offline";
  const statusDotClass =
    userStatus === "online"
      ? "bg-emerald-500"
      : userStatus === "idle"
        ? "bg-amber-400"
        : userStatus === "dnd"
          ? "bg-rose-500"
          : "bg-slate-300";
  const statusLabel =
    userStatus === "online"
      ? "Active now"
      : userStatus === "idle"
        ? "Idle"
        : userStatus === "dnd"
          ? "Do Not Disturb"
          : null;

  const handleStartGoogleMeet = (kind) => {
    window.open("https://meet.google.com/new", "_blank", "noopener,noreferrer");
    showToast.info(`Opening Google Meet for ${kind} call...`);
  };

  return (
    <div className="flex-1 bg-white rounded-2xl border border-[#E2E8F0] flex flex-col h-full overflow-hidden shadow-2xs min-w-0">
      {/* Chat Header */}
      <div className="h-16 px-4 sm:px-5 border-b border-slate-100 flex items-center justify-between gap-3 shrink-0 bg-white">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="md:hidden p-1.5 -ml-1 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer shrink-0"
              title="Back to conversations"
              aria-label="Back to conversations"
            >
              <ArrowLeft size={18} />
            </button>
          )}
          <div className="relative shrink-0">
            <Avatar src={activeChat.avatar} name={title} size="md" />
            {threadType === "dm" && (
              <PresenceIndicator
                status={userStatus}
                size="xs"
                withRing
                className="absolute -bottom-0.5 -right-0.5"
              />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <h4 className="font-bold text-sm text-slate-900 leading-tight truncate">
                {threadType === "channel" ? `#${title}` : title}
              </h4>
              {threadType === "channel" &&
                (activeChat?.isAdminAccess ||
                  (activeChat?.isMember === false &&
                    isSystemAdmin(currentUser))) && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200 text-[10px] font-bold shrink-0">
                    <Shield size={10} />
                    Admin access
                  </span>
                )}
              {threadType === "channel" &&
                activeChat?.isMember === false &&
                !isSystemAdmin(currentUser) && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[10px] font-bold shrink-0">
                    <Lock size={10} />
                    Locked
                  </span>
                )}
            </div>
            <p className="text-[11px] font-medium text-slate-400 truncate mt-0.5">
              {statusLabel ? (
                <span
                  className={`font-semibold ${
                    userStatus === "online"
                      ? "text-emerald-600"
                      : userStatus === "idle"
                        ? "text-amber-600"
                        : "text-rose-600"
                  }`}
                >
                  {statusLabel}
                </span>
              ) : (
                subtitle
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {[
            {
              icon: Phone,
              label: "Audio Call",
              action: () => handleStartGoogleMeet("audio"),
            },
            {
              icon: Video,
              label: "Video Call",
              action: () => handleStartGoogleMeet("video"),
            },
            {
              icon: Search,
              label: "Search Thread",
              action: () => showToast.info("Thread search coming soon."),
            },
            {
              icon: Pin,
              label: "Pinned Messages",
              action: () => showToast.info("Pinned messages coming soon."),
            },
          ].map(({ icon: Icon, label, action }) => (
            <button
              key={label}
              type="button"
              onClick={action}
              title={label}
              aria-label={label}
              className="hidden sm:flex p-2 rounded-xl border border-[#E2E8F0] text-slate-500 hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer"
            >
              <Icon size={15} />
            </button>
          ))}
          <button
            type="button"
            onClick={onToggleProfile}
            className="p-2 rounded-xl border border-[#E2E8F0] text-slate-500 hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer"
            title="Chat Details"
            aria-label="Chat Details"
          >
            <MoreVertical size={15} />
          </button>
        </div>
      </div>

      {/* Scrollable Message List or Locked Non-Member Preview */}
      {threadType === "channel" &&
      activeChat?.isMember === false &&
      !isSystemAdmin(currentUser) ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-slate-50/50">
          <div className="w-14 h-14 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center mb-4">
            <Lock size={24} className="text-slate-400" />
          </div>
          <h3 className="text-base font-bold text-slate-900">#{title}</h3>
          <p className="text-xs text-slate-500 max-w-sm mt-1.5 leading-relaxed">
            {activeChat?.description ||
              "You are not a member of this channel yet."}
          </p>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 mt-3 px-2.5 py-1 rounded-full bg-white border border-slate-200">
            <Users size={13} />
            <span>{activeChat?.memberCount || 0} members</span>
          </div>
          <button
            type="button"
            disabled={
              activeChat?.hasPendingRequest ||
              requestedChannelIds.has(String(activeChat?.id))
            }
            onClick={async () => {
              try {
                await channelService.requestToJoin(activeChat.id);
                setRequestedChannelIds((prev) => new Set(prev).add(String(activeChat.id)));
                showToast.success("Join request sent to channel admins.");
              } catch (err) {
                showToast.error(err, "Failed to request access.");
              }
            }}
            className="mt-5 px-4 py-2 rounded-xl text-xs font-bold bg-primary text-white hover:opacity-95 disabled:opacity-60 disabled:cursor-not-allowed inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <UserPlus size={14} />
            <span>
              {activeChat?.hasPendingRequest ||
              requestedChannelIds.has(String(activeChat?.id))
                ? "Request Sent"
                : "Request to Join"}
            </span>
          </button>
          <p className="text-[11px] text-slate-400 mt-3">
            Join this channel to view messages and members.
          </p>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto overflow-x-hidden px-4 sm:px-5 py-4 thin-scrollbar bg-white">
          {isLoading ? (
            <div className="text-center text-xs text-slate-400 py-10">
              Loading conversation history...
            </div>
          ) : annotatedMessages.length === 0 ? (
            <div className="text-center text-xs text-slate-400 py-10">
              No messages yet. Start the conversation below!
            </div>
          ) : (
            annotatedMessages.map((m) => (
              <React.Fragment key={m.id}>
                {m.showDateDivider && (
                  <div className="flex items-center justify-center my-4 first:mt-1">
                    <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-500 text-[11px] font-semibold">
                      {m.dateLabel}
                    </span>
                  </div>
                )}

                {m.type === "system" ? (
                  <div className="flex items-center justify-center my-2">
                    <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-500 text-[11px] font-medium">
                      {m.text}
                    </span>
                  </div>
                ) : (
                  <div
                    className={`group w-full flex ${m.isMe ? "justify-end" : "justify-start"} ${
                      m.isFirstInGroup ? "mt-3.5 first:mt-0" : "mt-1"
                    }`}
                  >
                    <div
                      className={`flex flex-col max-w-[75%] sm:max-w-[70%] ${
                        m.isMe ? "items-end" : "items-start"
                      }`}
                    >
                      <div
                        className={`relative flex items-center gap-1.5 ${m.isMe ? "flex-row" : "flex-row-reverse"}`}
                      >
                        {!m.isDeleted &&
                          editingId !== String(m.id || m._id) && (
                            <div
                              className={`${
                                openMenuId === String(m.id || m._id) ||
                                openReactionId === String(m.id || m._id)
                                  ? "opacity-100"
                                  : "opacity-0 group-hover:opacity-100"
                              } transition-opacity flex items-center gap-0.5 shrink-0 relative`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  const key = String(m.id || m._id);
                                  setOpenMenuId(null);
                                  setOpenReactionId((prev) =>
                                    prev === key ? null : key,
                                  );
                                }}
                                title="React"
                                aria-label="React to message"
                                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                              >
                                <Smile size={14} />
                              </button>

                              {m.isMe && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const key = String(m.id || m._id);
                                    setOpenReactionId(null);
                                    setOpenMenuId((prev) =>
                                      prev === key ? null : key,
                                    );
                                  }}
                                  title="More actions"
                                  aria-label="Message actions"
                                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                                >
                                  <MoreHorizontal size={14} />
                                </button>
                              )}

                              {openReactionId === String(m.id || m._id) && (
                                <div
                                  className={`absolute bottom-8 ${
                                    m.isMe ? "right-0" : "left-0"
                                  } z-30 bg-white border border-[#E2E8F0] rounded-full shadow-lg px-2 py-1 flex items-center gap-1`}
                                >
                                  {QUICK_EMOJIS.map((emoji) => (
                                    <button
                                      key={emoji}
                                      type="button"
                                      onClick={() =>
                                        handleToggleReaction(
                                          m.id || m._id,
                                          emoji,
                                        )
                                      }
                                      className="w-7 h-7 rounded-full hover:bg-slate-100 flex items-center justify-center text-sm cursor-pointer transition-transform hover:scale-110"
                                    >
                                      {emoji}
                                    </button>
                                  ))}
                                </div>
                              )}

                              {m.isMe &&
                                openMenuId === String(m.id || m._id) && (
                                  <div className="absolute bottom-8 right-0 z-30 w-28 bg-white border border-[#E2E8F0] rounded-xl shadow-lg py-1 text-xs">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        handleStartEdit(m);
                                      }}
                                      className="w-full px-3 py-1.5 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                                    >
                                      <Pencil size={12} />
                                      <span>Edit</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleDeleteMessage(m.id || m._id)
                                      }
                                      className="w-full px-3 py-1.5 text-left text-rose-600 hover:bg-rose-50 flex items-center gap-2 cursor-pointer"
                                    >
                                      <Trash2 size={12} />
                                      <span>Delete</span>
                                    </button>
                                  </div>
                                )}
                            </div>
                          )}

                        {editingId === String(m.id || m._id) ? (
                          <div className="flex items-center gap-1.5 bg-[#F8FAFC] border border-[#3f96fd] rounded-2xl px-3 py-1.5">
                            <input
                              type="text"
                              value={editingText}
                              onChange={(e) => setEditingText(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  handleSaveEdit(m.id || m._id);
                                } else if (e.key === "Escape") {
                                  handleCancelEdit();
                                }
                              }}
                              autoFocus
                              className="text-xs text-slate-800 bg-transparent focus:outline-none min-w-40"
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveEdit(m.id || m._id)}
                              disabled={isSavingEdit || !editingText.trim()}
                              title="Save"
                              className="p-1 rounded-lg text-emerald-600 hover:bg-emerald-50 cursor-pointer disabled:opacity-50"
                            >
                              <Check size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={handleCancelEdit}
                              title="Cancel"
                              className="p-1 rounded-lg text-slate-400 hover:bg-slate-200 cursor-pointer"
                            >
                              <X size={13} />
                            </button>
                          </div>
                        ) : m.isDeleted ? (
                          <div
                            className={`w-fit px-3.5 py-2 rounded-2xl text-xs italic text-left border ${
                              m.isMe
                                ? "bg-slate-50 text-slate-400 border-slate-200 rounded-br-sm"
                                : "bg-slate-50 text-slate-400 border-slate-200 rounded-bl-sm"
                            }`}
                          >
                            This message was deleted
                          </div>
                        ) : (
                          <div
                            className={`w-fit px-3.5 py-2 rounded-2xl text-xs leading-relaxed text-left break-words ${
                              m.isMe
                                ? "bg-[#3f96fd] text-white rounded-br-sm shadow-2xs"
                                : "bg-[#F1F5F9] text-slate-800 rounded-bl-sm"
                            }`}
                          >
                            <p className="whitespace-pre-wrap">{m.text}</p>

                            {m.attachment && (
                              <div className="mt-2 p-2.5 rounded-xl bg-white/90 border border-slate-200 flex items-center justify-between gap-3 text-slate-800">
                                <div className="flex items-center gap-2 min-w-0">
                                  <FileText
                                    size={15}
                                    className="text-[#3f96fd] shrink-0"
                                  />
                                  <div className="text-left min-w-0">
                                    <p className="font-semibold text-xs truncate max-w-44">
                                      {m.attachment.title}
                                    </p>
                                    <span className="text-[10px] text-slate-400">
                                      {m.attachment.size}
                                    </span>
                                  </div>
                                </div>
                                {m.attachment.url &&
                                  isSafeHttpUrl(m.attachment.url) && (
                                    <a
                                      href={m.attachment.url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="p-1 rounded-lg text-[#3f96fd] hover:bg-slate-100 transition-colors shrink-0"
                                      title="Open attachment"
                                    >
                                      <ExternalLink size={14} />
                                    </a>
                                  )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {!m.isDeleted &&
                        Array.isArray(m.reactions) &&
                        m.reactions.length > 0 && (
                          <div
                            className={`flex flex-wrap items-center gap-1 -mt-[3px] mb-0.5 relative z-10 ${m.isMe ? "justify-end mr-1" : "justify-start ml-1"}`}
                          >
                            {m.reactions.map((r) => (
                              <button
                                key={r.emoji}
                                type="button"
                                onClick={() =>
                                  handleToggleReaction(m.id || m._id, r.emoji)
                                }
                                className={`inline-flex items-center gap-0.5 px-1 py-0.5 rounded-full text-[11px] leading-none font-semibold border shadow-xs transition-colors cursor-pointer ${
                                  r.reactedByMe
                                    ? "bg-[#eff6ff] border-[#3f96fd]/40 text-[#2b83eb]"
                                    : "bg-white border-[#E2E8F0] text-slate-600 hover:bg-slate-50"
                                }`}
                              >
                                <span className="text-[13px] leading-none">
                                  {r.emoji}
                                </span>
                                {r.count > 1 && (
                                  <span className="pr-0.5">{r.count}</span>
                                )}
                              </button>
                            ))}
                          </div>
                        )}

                      {(m.isLastInGroup || m.isEdited) && (
                        <div
                          className={`flex items-center gap-1 mt-1 px-1 text-[10px] font-medium text-slate-400 ${
                            m.isMe ? "justify-end" : ""
                          }`}
                        >
                          {!m.isDeleted && m.isEdited && (
                            <span className="italic">(edited)</span>
                          )}
                          <span>{m.displayTime}</span>
                          {m.isMe &&
                            !m.isDeleted &&
                            (m.readAt ? (
                              <CheckCheck
                                size={12}
                                className="text-[#3f96fd]"
                                title="Read"
                              />
                            ) : m.deliveredAt ? (
                              <CheckCheck
                                size={12}
                                className="text-slate-400"
                                title="Delivered"
                              />
                            ) : (
                              <Check
                                size={12}
                                className="text-slate-400"
                                title="Sent"
                              />
                            ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </React.Fragment>
            ))
          )}

          {typingUser && (
            <div className="flex items-center gap-2 text-xs text-slate-400 px-1 mt-3">
              <span className="inline-flex gap-1 px-3 py-2 rounded-2xl bg-[#F1F5F9]">
                <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce" />
                <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce [animation-delay:150ms]" />
                <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce [animation-delay:300ms]" />
              </span>
            </div>
          )}
          <div ref={bottomRef} />
        </div>
      )}

      {/* Composer */}
      {threadType === "channel" &&
      activeChat?.isMember === false &&
      !isSystemAdmin(currentUser) ? (
        <div
          className="p-3.5 bg-slate-50 border-t border-slate-100 text-center flex items-center justify-center gap-2"
          title="You must join this channel to send messages"
        >
          <Lock size={13} className="text-slate-400" />
          <p className="text-xs font-semibold text-slate-500">
            Join this channel to send messages
          </p>
        </div>
      ) : threadType === "channel" &&
        activeChat?.settings?.onlyAdminsCanSend &&
        !["owner", "admin"].includes(activeChat?.myRole) &&
        !isSystemAdmin(currentUser) ? (
        <div className="p-3.5 bg-slate-50 border-t border-slate-100 text-center">
          <p className="text-xs font-semibold text-slate-500">
            Only admins can send messages
          </p>
        </div>
      ) : (
        <form
          onSubmit={handleSend}
          className="p-3.5 bg-white border-t border-slate-100 flex items-center gap-2.5 relative"
        >
          {showEmojiPicker && (
            <div className="absolute bottom-16 right-16 z-20 bg-white border border-[#E2E8F0] rounded-xl shadow-lg p-1.5 flex items-center gap-1">
              {QUICK_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => handleAppendEmoji(emoji)}
                  className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-base cursor-pointer"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}

          <div className="flex-1 flex items-center bg-[#F8FAFC] rounded-full border border-[#E2E8F0] focus-within:border-[#3f96fd] focus-within:bg-white transition-all px-3.5">
            <input
              ref={inputRef}
              type="text"
              placeholder={`Message ${threadType === "channel" ? `#${title}` : title}...`}
              value={inputText}
              onChange={handleInputChange}
              className="flex-1 py-2.5 bg-transparent text-slate-800 text-xs font-medium focus:outline-none placeholder:text-slate-400 min-w-0"
            />
            <div className="flex items-center gap-1 shrink-0 ml-2">
              <button
                type="button"
                onClick={() =>
                  showToast.info("File attachments in chat coming soon.")
                }
                title="Attach file"
                aria-label="Attach file"
                className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <Paperclip size={15} />
              </button>
              <button
                type="button"
                onClick={() => setShowEmojiPicker((prev) => !prev)}
                title="Add emoji"
                aria-label="Add emoji"
                className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <Smile size={15} />
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={!inputText.trim() || isSending}
            title="Send message"
            aria-label="Send message"
            className="w-10 h-10 rounded-full bg-[#3f96fd] hover:bg-[#2b83eb] text-white flex items-center justify-center shadow-xs disabled:bg-slate-100 disabled:text-slate-400 disabled:shadow-none disabled:cursor-not-allowed transition-all cursor-pointer shrink-0"
          >
            <Send size={16} className="ml-0.5" />
          </button>
        </form>
      )}
    </div>
  );
};

export default ChatWindow;
