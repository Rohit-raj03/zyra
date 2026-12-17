import React, { useState, useEffect } from "react";
import { Avatar } from "../../../shared/components/ui/Avatar.jsx";
import { PresenceIndicator } from "../../../shared/components/ui/PresenceIndicator.jsx";
import {
  Mail,
  Clock,
  FileText,
  Bell,
  X,
  MessageSquare,
  Phone,
  Video,
  Pencil,
  UserPlus,
  UserMinus,
  Shield,
  ShieldCheck,
  Users,
  Check,
} from "lucide-react";
import { isSafeHttpUrl } from "../../../shared/utils/isSafeHttpUrl.js";
import { usePresence } from "../../../shared/hooks/usePresence.js";
import { useTeam } from "../../team/hooks/useTeam.js";
import { messageService } from "../services/message.service.js";
import { showToast } from "../../../shared/utils/toast.js";

/**
 * Feature Component: ChatUserProfile
 * Layer: features/messages/components/
 * Responsibility: Displays active participant/channel info, shared files, and persisted mute toggle.
 */
export const ChatUserProfile = ({
  user,
  sharedFiles = [],
  muted = false,
  onToggleMute,
  onChannelUpdated,
  onClose,
}) => {
  const { getUserStatus } = usePresence();
  const { members: teamMembers = [] } = useTeam();
  const [editingChannel, setEditingChannel] = useState(false);
  const [channelName, setChannelName] = useState("");
  const [channelDesc, setChannelDesc] = useState("");
  const [savingChannel, setSavingChannel] = useState(false);
  const [showAddMember, setShowAddMember] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState("");
  const [addAsAdmin, setAddAsAdmin] = useState(false);
  const [memberBusyId, setMemberBusyId] = useState(null);

  useEffect(() => {
    setEditingChannel(false);
    setShowAddMember(false);
    setSelectedMemberId("");
    setAddAsAdmin(false);
    setChannelName(user?.name || "");
    setChannelDesc(user?.description || "");
  }, [user?.id, user?.name, user?.description]);

  if (!user) return null;

  const isChannel = user.type === "channel";
  const status = !isChannel ? getUserStatus(user.id || user._id) : "offline";
  const channelMembers = Array.isArray(user.members) ? user.members : [];
  const memberIdSet = new Set(channelMembers.map((m) => String(m.id || m._id)));
  const availableToAdd = teamMembers.filter(
    (m) => !memberIdSet.has(String(m.id || m._id)),
  );

  const handleSaveChannel = async (e) => {
    e.preventDefault();
    if (!isChannel || !user.id) return;
    setSavingChannel(true);
    try {
      const res = await messageService.updateChannel(user.id, {
        name: channelName,
        description: channelDesc,
      });
      if (res?.channel) {
        onChannelUpdated?.(res.channel);
        setEditingChannel(false);
        showToast.success("Channel settings updated.");
      }
    } catch (err) {
      showToast.error(err, "Failed to update channel.");
    } finally {
      setSavingChannel(false);
    }
  };

  const handleAddMember = async () => {
    if (!selectedMemberId || !user.id) return;
    setMemberBusyId(selectedMemberId);
    try {
      const res = await messageService.addChannelMember(
        user.id,
        selectedMemberId,
        addAsAdmin,
      );
      if (res?.channel) {
        onChannelUpdated?.(res.channel);
        setSelectedMemberId("");
        setAddAsAdmin(false);
        setShowAddMember(false);
        showToast.success("Member added to channel.");
      }
    } catch (err) {
      showToast.error(err, "Failed to add member.");
    } finally {
      setMemberBusyId(null);
    }
  };

  const handleRemoveMember = async (memberId) => {
    if (!user.id || !memberId) return;
    setMemberBusyId(memberId);
    try {
      const res = await messageService.removeChannelMember(user.id, memberId);
      if (res?.channel) {
        onChannelUpdated?.(res.channel);
        showToast.success("Member removed from channel.");
      }
    } catch (err) {
      showToast.error(err, "Failed to remove member.");
    } finally {
      setMemberBusyId(null);
    }
  };

  const handleToggleAdmin = async (memberId, nextIsAdmin) => {
    if (!user.id || !memberId) return;
    setMemberBusyId(memberId);
    try {
      const res = await messageService.updateChannelMemberRole(
        user.id,
        memberId,
        nextIsAdmin,
      );
      if (res?.channel) {
        onChannelUpdated?.(res.channel);
        showToast.success(
          nextIsAdmin ? "Channel admin granted." : "Channel admin removed.",
        );
      }
    } catch (err) {
      showToast.error(err, "Failed to update member role.");
    } finally {
      setMemberBusyId(null);
    }
  };

  return (
    <div className="w-76 xl:w-80 bg-white rounded-2xl border border-border-default flex flex-col h-full overflow-y-auto p-4 shadow-2xs relative thin-scrollbar">
      <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
            aria-label="Close details"
          >
            <X size={16} />
          </button>
        )}
        <span className="text-sm font-bold text-slate-900">
          {isChannel ? "Channel Info" : "User Info"}
        </span>
      </div>

      <div className="text-center py-4 border-b border-slate-100">
        <div className="relative inline-block mb-3">
          <Avatar
            src={user.avatar}
            name={user.name}
            size="lg"
            className="w-20 h-20 text-xl mx-auto ring-4 ring-slate-100"
          />
          {!isChannel && (
            <PresenceIndicator
              status={status}
              size="md"
              withRing
              className="absolute bottom-0.5 right-0.5"
            />
          )}
        </div>
        <div className="flex items-center justify-center gap-1.5">
          <h4 className="font-bold text-base text-slate-900">
            {isChannel ? `#${user.name}` : user.name}
          </h4>
          {isChannel && (
            <button
              type="button"
              onClick={() => setEditingChannel((prev) => !prev)}
              title="Edit channel settings"
              className="p-1 rounded-md text-slate-400 hover:text-primary hover:bg-slate-100 cursor-pointer"
            >
              <Pencil size={13} />
            </button>
          )}
        </div>
        <p className="text-xs font-medium text-slate-500 mt-0.5">
          {user.description ||
            user.role ||
            (isChannel ? "Workspace Channel" : "Team Member")}
        </p>
        {isChannel && editingChannel && (
          <form
            onSubmit={handleSaveChannel}
            className="mt-3 p-2.5 rounded-xl bg-[#F8FAFC] border border-border-default space-y-2 text-left"
          >
            <input
              type="text"
              value={channelName}
              onChange={(e) => setChannelName(e.target.value)}
              placeholder="Channel name"
              className="w-full px-2.5 py-1.5 text-xs bg-white rounded-lg border border-border-default focus:border-primary focus:outline-none"
              disabled={savingChannel}
            />
            <input
              type="text"
              value={channelDesc}
              onChange={(e) => setChannelDesc(e.target.value)}
              placeholder="Channel description"
              className="w-full px-2.5 py-1.5 text-xs bg-white rounded-lg border border-border-default focus:border-primary focus:outline-none"
              disabled={savingChannel}
            />
            <div className="flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setEditingChannel(false)}
                className="px-2 py-1 text-[11px] font-medium text-slate-500 hover:bg-slate-200/60 rounded-lg cursor-pointer"
                disabled={savingChannel}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingChannel || channelName.trim().length < 2}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-primary text-white hover:bg-primary-hover rounded-lg disabled:opacity-50 cursor-pointer"
              >
                <Check size={12} />
                {savingChannel ? "Saving..." : "Save"}
              </button>
            </div>
          </form>
        )}
        {!isChannel && (
          <span className="inline-block mt-2 px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[11px] font-semibold capitalize">
            {user.systemRole || "Member"}
          </span>
        )}

        {!isChannel && (
          <div className="grid grid-cols-4 gap-1.5 mt-4">
            <button
              type="button"
              onClick={() => showToast.info(`Chatting with ${user.name}`)}
              className="flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl border border-border-default hover:bg-slate-50 text-slate-600 cursor-pointer"
            >
              <MessageSquare size={14} />
              <span className="text-[10px] font-medium">Message</span>
            </button>
            <button
              type="button"
              onClick={() => {
                window.open(
                  "https://meet.google.com/new",
                  "_blank",
                  "noopener,noreferrer",
                );
                showToast.info("Opening Google Meet for audio call...");
              }}
              className="flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl border border-border-default hover:bg-slate-50 text-slate-600 cursor-pointer"
            >
              <Phone size={14} />
              <span className="text-[10px] font-medium">Audio Call</span>
            </button>
            <button
              type="button"
              onClick={() => {
                window.open(
                  "https://meet.google.com/new",
                  "_blank",
                  "noopener,noreferrer",
                );
                showToast.info("Opening Google Meet for video call...");
              }}
              className="flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl border border-border-default hover:bg-slate-50 text-slate-600 cursor-pointer"
            >
              <Video size={14} />
              <span className="text-[10px] font-medium">Video Call</span>
            </button>
            <a
              href={user.email ? `mailto:${user.email}` : "#"}
              className="flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl border border-border-default hover:bg-slate-50 text-slate-600"
            >
              <Mail size={14} />
              <span className="text-[10px] font-medium">Email</span>
            </a>
          </div>
        )}
      </div>

      {!isChannel && (
        <div className="my-3.5 p-3 rounded-xl bg-[#F8FAFC] border border-border-default space-y-2">
          <div className="text-xs font-bold text-slate-800">
            Contact Details
          </div>
          <div className="flex items-center gap-2.5 text-xs text-slate-600">
            <Mail size={14} className="text-slate-400 shrink-0" />
            <span className="truncate">{user.email || "—"}</span>
          </div>
          <div className="flex items-center gap-2.5 text-xs text-slate-600">
            <Clock size={14} className="text-slate-400 shrink-0" />
            <span>{user.timezone || "Asia/Kolkata (GMT+5:30)"}</span>
          </div>
        </div>
      )}

      {isChannel && (
        <div className="my-3.5 p-3 rounded-xl bg-[#F8FAFC] border border-border-default space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <Users size={13} className="text-primary" />
              Members ({channelMembers.length})
            </span>
            <button
              type="button"
              onClick={() => setShowAddMember((prev) => !prev)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-border-default text-[11px] font-semibold text-primary hover:bg-primary-light transition-colors cursor-pointer"
            >
              <UserPlus size={12} />
              Add
            </button>
          </div>

          {showAddMember && (
            <div className="p-2.5 rounded-lg bg-white border border-border-default space-y-2">
              <select
                value={selectedMemberId}
                onChange={(e) => setSelectedMemberId(e.target.value)}
                className="w-full px-2 py-1.5 text-xs bg-[#F8FAFC] rounded-lg border border-border-default focus:border-primary focus:outline-none"
              >
                <option value="">Select team member...</option>
                {availableToAdd.map((m) => {
                  const mid = String(m.id || m._id);
                  return (
                    <option key={mid} value={mid}>
                      {m.name} ({m.email || m.role || "Member"})
                    </option>
                  );
                })}
              </select>
              <label className="flex items-center gap-2 text-[11px] text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={addAsAdmin}
                  onChange={(e) => setAddAsAdmin(e.target.checked)}
                  className="rounded text-primary focus:ring-primary"
                />
                Grant channel admin role
              </label>
              <div className="flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowAddMember(false)}
                  className="px-2 py-1 text-[11px] text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!selectedMemberId || Boolean(memberBusyId)}
                  onClick={handleAddMember}
                  className="px-2.5 py-1 text-[11px] font-semibold bg-primary text-white hover:bg-primary-hover rounded-lg disabled:opacity-50 cursor-pointer"
                >
                  {memberBusyId === selectedMemberId ? "Adding..." : "Add Member"}
                </button>
              </div>
            </div>
          )}

          {channelMembers.length > 0 ? (
            <div className="space-y-1.5 max-h-52 overflow-y-auto thin-scrollbar pr-0.5">
              {channelMembers.map((m) => {
                const mid = String(m.id || m._id);
                const mStatus = getUserStatus(mid);
                const busy = memberBusyId === mid;
                return (
                  <div
                    key={mid}
                    className="p-2 rounded-lg bg-white border border-slate-100 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="relative shrink-0">
                        <Avatar
                          src={m.avatar}
                          name={m.name}
                          className="w-7 h-7 text-[10px]"
                        />
                        <PresenceIndicator
                          status={mStatus}
                          size="sm"
                          withRing
                          className="absolute -bottom-0.5 -right-0.5"
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold text-slate-800 truncate">
                            {m.name}
                          </span>
                          {m.isAdmin && (
                            <span className="px-1.5 py-0.2 rounded-full bg-primary-light text-primary text-[9px] font-bold shrink-0">
                              Admin
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-slate-400 truncate">
                          {m.jobTitle || m.role || "Member"}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleToggleAdmin(mid, !m.isAdmin)}
                        title={
                          m.isAdmin
                            ? "Revoke channel admin"
                            : "Make channel admin"
                        }
                        className={`p-1 rounded-md transition-colors cursor-pointer ${
                          m.isAdmin
                            ? "text-primary bg-primary-light hover:bg-primary-subtle"
                            : "text-slate-400 hover:text-primary hover:bg-slate-100"
                        }`}
                      >
                        {m.isAdmin ? (
                          <ShieldCheck size={13} />
                        ) : (
                          <Shield size={13} />
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleRemoveMember(mid)}
                        title="Remove from channel"
                        className="p-1 rounded-md text-slate-400 hover:text-rose-500 hover:bg-rose-50 transition-colors cursor-pointer"
                      >
                        <UserMinus size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-[11px] text-slate-400 py-1">
              No members explicitly added yet. Use Add to invite team members.
            </p>
          )}
        </div>
      )}

      <div className="p-3 rounded-xl bg-[#F8FAFC] border border-border-default space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-800">
            Shared Files ({sharedFiles.length})
          </span>
        </div>
        {sharedFiles.length > 0 ? (
          <div className="space-y-2">
            {sharedFiles.map((f, idx) => (
              <div
                key={f.id || f.name || idx}
                className="p-2 rounded-lg bg-white border border-slate-100 flex items-center justify-between text-xs"
              >
                <div className="flex items-center gap-2 truncate">
                  <FileText size={14} className="text-primary shrink-0" />
                  {f.url && isSafeHttpUrl(f.url) ? (
                    <a
                      href={f.url}
                      target="_blank"
                      rel="noreferrer"
                      className="truncate text-slate-700 font-medium hover:text-primary"
                    >
                      {f.name}
                    </a>
                  ) : (
                    <span className="truncate text-slate-700 font-medium">
                      {f.name}
                    </span>
                  )}
                </div>
                <span className="text-[10px] text-slate-400 font-semibold shrink-0 pl-2">
                  {f.size || "—"}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex items-center gap-3 py-2">
            <div className="w-9 h-9 rounded-lg bg-white border border-border-default flex items-center justify-center text-slate-400 shrink-0">
              <FileText size={16} />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-700">
                No shared files yet
              </p>
              <p className="text-[11px] text-slate-400">
                Shared documents, images, and links will appear here
              </p>
            </div>
          </div>
        )}
      </div>

      <div className="mt-auto pt-4">
        <div className="p-3 rounded-xl bg-white border border-border-default flex items-center justify-between text-xs text-slate-700">
          <div className="flex items-center gap-2">
            <Bell size={15} className="text-slate-400" />
            <span className="font-semibold">Mute Notifications</span>
          </div>
          <input
            type="checkbox"
            checked={Boolean(muted)}
            onChange={(e) => onToggleMute?.(e.target.checked)}
            className="rounded text-primary focus:ring-primary cursor-pointer"
          />
        </div>
      </div>
    </div>
  );
};

export default ChatUserProfile;
