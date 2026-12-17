import React, { useState, useCallback, useEffect } from "react";
import { ChatSidebar } from "../../features/messages/components/ChatSidebar.jsx";
import { ChatWindow } from "../../features/messages/components/ChatWindow.jsx";
import { ChatUserProfile } from "../../features/messages/components/ChatUserProfile.jsx";
import { messageService } from "../../features/messages/services/message.service.js";
import { onSocketEvent } from "../../shared/services/socket.service.js";
import { showToast } from "../../shared/utils/toast.js";

/**
 * Presentation Layer: MessagesPage
 * Layer: pages/messages/
 * Responsibility: Server-persisted team messaging hub integrating channels, member DMs, and mute preferences.
 */
export const MessagesPage = () => {
  const [activeChat, setActiveChat] = useState(null);
  const [threadMeta, setThreadMeta] = useState({ sharedFiles: [], muted: false });
  const [showProfile, setShowProfile] = useState(true);
  const [isMobileThreadView, setIsMobileThreadView] = useState(false);

  const handleSelectChat = useCallback((chat) => {
    setActiveChat(chat);
    setIsMobileThreadView(true);
  }, []);

  const handleChannelUpdated = useCallback((updatedChannel) => {
    if (!updatedChannel?.id) return;
    setActiveChat((prev) =>
      prev?.type === "channel" && String(prev.id) === String(updatedChannel.id)
        ? { ...prev, ...updatedChannel }
        : prev,
    );
  }, []);

  useEffect(() => {
    const unsub = onSocketEvent("channel:updated", ({ channel }) => {
      if (channel?.id) handleChannelUpdated(channel);
    });
    return () => unsub();
  }, [handleChannelUpdated]);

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
          onToggleProfile={() => setShowProfile((prev) => !prev)}
          onBack={() => setIsMobileThreadView(false)}
          onThreadMetaLoaded={setThreadMeta}
        />
      </div>

      {showProfile && activeChat && (
        <div className="hidden xl:block">
          <ChatUserProfile
            user={activeChat}
            sharedFiles={threadMeta.sharedFiles}
            muted={threadMeta.muted}
            onToggleMute={handleToggleMute}
            onChannelUpdated={handleChannelUpdated}
            onClose={() => setShowProfile(false)}
          />
        </div>
      )}

      {showProfile && activeChat && (
        <div
          className="xl:hidden fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-200"
          onClick={() => setShowProfile(false)}
        >
          <div className="h-full" onClick={(e) => e.stopPropagation()}>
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
    </div>
  );
};

export default MessagesPage;
