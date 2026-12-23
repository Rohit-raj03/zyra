import React, { useState, useCallback, useEffect } from "react";
import { ChatSidebar } from "../../features/messages/components/ChatSidebar.jsx";
import { ChatWindow } from "../../features/messages/components/ChatWindow.jsx";
import { ChatUserProfile } from "../../features/messages/components/ChatUserProfile.jsx";
import { ChannelInfoDrawer } from "../../features/channels/components/ChannelInfoDrawer.jsx";
import { NewChannelModal } from "../../features/channels/components/NewChannelModal.jsx";
import { messageService } from "../../features/messages/services/message.service.js";
import { useAuth } from "../../features/auth/hooks/useAuth.js";
import { onSocketEvent } from "../../shared/services/socket.service.js";
import { showToast } from "../../shared/utils/toast.js";
import { SOCKET_EVENTS } from "../../shared/constants/socketEvents.js";

/**
 * Presentation Layer: MessagesPage
 * Layer: pages/messages/
 * Responsibility: Server-persisted team messaging hub integrating channels, member DMs, and mute preferences.
 */
export const MessagesPage = () => {
  const { user: currentUser } = useAuth();
  const currentUserId = String(currentUser?._id || currentUser?.id || "");
  const [activeChat, setActiveChat] = useState(null);
  const [threadMeta, setThreadMeta] = useState({ sharedFiles: [], muted: false });
  const [showProfile, setShowProfile] = useState(false);
  const [isChannelDrawerOpen, setIsChannelDrawerOpen] = useState(false);
  const [isNewChannelOpen, setIsNewChannelOpen] = useState(false);
  const [isMobileThreadView, setIsMobileThreadView] = useState(false);

  const handleSelectChat = useCallback((chat) => {
    setActiveChat(chat);
    setIsMobileThreadView(true);
    setIsChannelDrawerOpen(false);
  }, []);

  const handleToggleProfile = useCallback(() => {
    if (activeChat?.type === "channel") {
      setIsChannelDrawerOpen((prev) => !prev);
      return;
    }
    setShowProfile((prev) => !prev);
  }, [activeChat?.type]);

  const handleChannelUpdated = useCallback((updatedChannel) => {
    if (!updatedChannel?.id) return;
    setActiveChat((prev) =>
      prev?.type === "channel" && String(prev.id) === String(updatedChannel.id)
        ? { ...prev, ...updatedChannel, channelType: updatedChannel.type || prev.channelType, type: "channel" }
        : prev,
    );
  }, []);

  useEffect(() => {
    const unsubs = [
      onSocketEvent(SOCKET_EVENTS.CHANNEL_UPDATED, ({ channel }) => {
        if (channel?.id) handleChannelUpdated(channel);
      }),
      onSocketEvent(SOCKET_EVENTS.CHANNEL_SETTINGS_CHANGED, ({ channelId, settings }) => {
        setActiveChat((prev) =>
          prev?.type === "channel" && String(prev.id) === String(channelId)
            ? { ...prev, settings }
            : prev,
        );
      }),
      onSocketEvent(SOCKET_EVENTS.CHANNEL_MEMBER_ROLE_CHANGED, ({ channelId, userId, role }) => {
        if (String(userId) !== currentUserId) return;
        setActiveChat((prev) =>
          prev?.type === "channel" && String(prev.id) === String(channelId)
            ? { ...prev, myRole: role }
            : prev,
        );
      }),
      onSocketEvent(SOCKET_EVENTS.CHANNEL_MEMBER_ADDED, ({ channelId, userId }) => {
        if (String(userId) !== currentUserId) return;
        setActiveChat((prev) =>
          prev?.type === "channel" && String(prev.id) === String(channelId)
            ? { ...prev, isMember: true, myRole: prev.myRole || "member", hasPendingRequest: false }
            : prev,
        );
      }),
      onSocketEvent(SOCKET_EVENTS.CHANNEL_MEMBER_REMOVED, ({ channelId, userId }) => {
        if (String(userId) !== currentUserId) return;
        setActiveChat((prev) =>
          prev?.type === "channel" && String(prev.id) === String(channelId)
            ? { ...prev, isMember: false, myRole: null }
            : prev,
        );
        setIsChannelDrawerOpen(false);
      }),
      onSocketEvent(SOCKET_EVENTS.CHANNEL_DELETED, ({ channelId }) => {
        setActiveChat((prev) =>
          prev?.type === "channel" && String(prev.id) === String(channelId) ? null : prev,
        );
        setIsChannelDrawerOpen(false);
      }),
    ];
    return () => unsubs.forEach((fn) => fn?.());
  }, [handleChannelUpdated, currentUserId]);

  const handleToggleMute = async (nextMuted) => {
    if (!activeChat?.id) return;
    try {
      await messageService.toggleMute({
        threadType: activeChat.type === "dm" ? "dm" : "channel",
        targetId: activeChat.id,
        muted: nextMuted,
      });
      setThreadMeta((prev) => ({ ...prev, muted: nextMuted }));
      showToast.success(nextMuted ? "Conversation muted." : "Conversation unmuted.");
    } catch (err) {
      showToast.error(err, "Failed to update notification mute.");
    }
  };

  return (
    <div className="h-[calc(100vh-8rem)] flex gap-4 lg:gap-5 overflow-hidden max-w-7xl mx-auto">
      <div
        className={`w-full md:w-auto h-full ${
          isMobileThreadView ? "hidden md:block" : "block"
        }`}
      >
        <ChatSidebar activeChat={activeChat} onSelectChat={handleSelectChat} />
      </div>

      <div
        className={`w-full flex-1 h-full ${
          isMobileThreadView ? "flex flex-col" : "hidden md:flex md:flex-col"
        }`}
      >
        <ChatWindow
          activeChat={activeChat}
          isVisible={isMobileThreadView}
          onToggleProfile={handleToggleProfile}
          onBack={() => setIsMobileThreadView(false)}
          onThreadMetaLoaded={setThreadMeta}
        />
      </div>

      {/* DM Right Slide-In Profile Drawer with Blurred Backdrop */}
      {showProfile && activeChat && activeChat.type !== "channel" && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={() => setShowProfile(false)}
        >
          <div
            className="h-full animate-in slide-in-from-right duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <ChatUserProfile
              user={activeChat}
              sharedFiles={threadMeta.sharedFiles}
              muted={threadMeta.muted}
              onToggleMute={handleToggleMute}
              onChannelUpdated={handleChannelUpdated}
              onClose={() => setShowProfile(false)}
            />
          </div>
        </div>
      )}

      {/* Channel Info, Members & Settings Drawer (Right Slide-In with Blurred Backdrop) */}
      <ChannelInfoDrawer
        isOpen={isChannelDrawerOpen && activeChat?.type === "channel"}
        channelId={activeChat?.id}
        currentUserId={currentUserId}
        currentUserRole={currentUser?.role || ""}
        initialChannel={activeChat}
        onClose={() => setIsChannelDrawerOpen(false)}
        onChannelUpdated={handleChannelUpdated}
        onChannelDeleted={() => setActiveChat(null)}
        onChannelLeft={() => setActiveChat(null)}
      />

      {/* New Channel Modal */}
      <NewChannelModal
        isOpen={isNewChannelOpen}
        onClose={() => setIsNewChannelOpen(false)}
        onCreated={(channel) => {
          setActiveChat({ ...channel, type: "channel" });
          setIsMobileThreadView(true);
        }}
      />
    </div>
  );
};

export default MessagesPage;
