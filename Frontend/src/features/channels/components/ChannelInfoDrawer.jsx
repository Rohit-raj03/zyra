import React, { useState, useEffect } from "react";
import {
  X,
  Hash,
  Crown,
  Shield,
  MoreVertical,
  UserPlus,
  LogOut,
  Trash2,
  Settings,
  Pencil,
  Check,
  Loader2,
  UserMinus,
  ShieldOff,
  ArrowRightLeft,
} from "lucide-react";
import { Avatar } from "../../../shared/components/ui/Avatar.jsx";
import { MemberSearchPicker } from "./MemberSearchPicker.jsx";
import { channelService } from "../services/channel.service.js";
import {
  CHANNEL_ACTIONS,
  CHANNEL_ROLES,
  isSystemAdmin,
  canPerform,
} from "../utils/channelPermission.js";
import { showToast } from "../../../shared/utils/toast.js";

/**
 * Left-side slide-in drawer with blurred backdrop for Channel Details,
 * Members management, and Admin-only Settings.
 */
export const ChannelInfoDrawer = ({
  isOpen,
  channelId,
  currentUserId,
  currentUserRole = "",
  initialChannel = null,
  onClose,
  onChannelUpdated,
  onChannelDeleted,
  onChannelLeft,
}) => {
  const [channel, setChannel] = useState(initialChannel);
  const [loading, setLoading] = useState(false);
  const [openMenuUserId, setOpenMenuUserId] = useState(null);

  // Edit info state
  const [isEditingInfo, setIsEditingInfo] = useState(false);
  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [savingInfo, setSavingInfo] = useState(false);

  // Add members state
  const [showAddPicker, setShowAddPicker] = useState(false);
  const [usersToAdd, setUsersToAdd] = useState([]);
  const [addingMembers, setAddingMembers] = useState(false);
  const [joinRequests, setJoinRequests] = useState([]);

  // Settings / action busy flags
  const [savingSetting, setSavingSetting] = useState(false);

  useEffect(() => {
    if (!isOpen || !channelId) return;
    let active = true;
    setLoading(true);
    channelService
      .getChannelDetails(channelId)
      .then((res) => {
        if (!active) return;
        setChannel(res.channel);
        setEditName(res.channel?.name || "");
        setEditDesc(res.channel?.description || "");
      })
      .catch((err) => {
        if (!active) return;
        showToast.error(err, "Failed to load channel details.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, channelId]);

  useEffect(() => {
    if (initialChannel && String(initialChannel.id) === String(channelId)) {
      setChannel((prev) => (prev ? { ...prev, ...initialChannel } : initialChannel));
    }
  }, [initialChannel, channelId]);

  useEffect(() => {
    const onEsc = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    if (isOpen) document.addEventListener("keydown", onEsc);
    return () => document.removeEventListener("keydown", onEsc);
  }, [isOpen, onClose]);

  const myRole = channel?.myRole || null;
  const sysAdmin = isSystemAdmin(currentUserRole);
  const settings = channel?.settings || {};
  const members = channel?.members || [];
  const perms = channel?.permissions || {};
  const membershipObj = myRole ? { role: myRole } : null;
  const userObj = { id: currentUserId, role: currentUserRole };

  const canEditInfo =
    perms.canEditInfo ?? canPerform(userObj, membershipObj, CHANNEL_ACTIONS.EDIT_INFO, channel);
  const canEditSettings =
    perms.canEditSettings ??
    canPerform(userObj, membershipObj, CHANNEL_ACTIONS.EDIT_SETTINGS, channel);
  const canAddMembers =
    perms.canAddMembers ?? canPerform(userObj, membershipObj, CHANNEL_ACTIONS.ADD_MEMBER, channel);
  const canManageJoinRequests =
    perms.canManageJoinRequests ??
    canPerform(userObj, membershipObj, CHANNEL_ACTIONS.MANAGE_JOIN_REQUESTS, channel);
  const canDeleteChannel =
    perms.canDeleteChannel ??
    canPerform(userObj, membershipObj, CHANNEL_ACTIONS.DELETE_CHANNEL, channel);
  const canLeave =
    perms.canLeave ?? canPerform(userObj, membershipObj, CHANNEL_ACTIONS.LEAVE_CHANNEL, channel);

  useEffect(() => {
    if (!isOpen || !channelId || !canManageJoinRequests) return;
    let active = true;
    channelService
      .listJoinRequests(channelId)
      .then((res) => {
        if (active) setJoinRequests(res?.requests || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpen, channelId, canManageJoinRequests]);

  if (!isOpen) return null;

  const handleJoinRequestDecision = async (reqUser, approve) => {
    try {
      if (approve) {
        await channelService.approveJoinRequest(channelId, reqUser.userId);
        showToast.success(`${reqUser.name} approved.`);
      } else {
        await channelService.rejectJoinRequest(channelId, reqUser.userId);
        showToast.success(`${reqUser.name} rejected.`);
      }
      setJoinRequests((prev) => prev.filter((r) => String(r.userId) !== String(reqUser.userId)));
    } catch (err) {
      showToast.error(err, "Failed to update join request.");
    }
  };

  const handleSaveInfo = async () => {
    if (editName.trim().length < 2) {
      showToast.error("Channel name must be at least 2 characters.");
      return;
    }
    setSavingInfo(true);
    try {
      const res = await channelService.updateChannel(channelId, {
        name: editName.trim(),
        description: editDesc.trim(),
      });
      setChannel((prev) => ({ ...prev, ...res.channel }));
      onChannelUpdated?.(res.channel);
      setIsEditingInfo(false);
      showToast.success("Channel info updated.");
    } catch (err) {
      showToast.error(err, "Failed to update channel info.");
    } finally {
      setSavingInfo(false);
    }
  };

  const handleToggleSetting = async (key) => {
    if (!canEditSettings || savingSetting) return;
    setSavingSetting(true);
    const nextVal = !settings[key];
    try {
      const res = await channelService.updateSettings(channelId, { [key]: nextVal });
      setChannel((prev) => ({ ...prev, settings: res.settings }));
      onChannelUpdated?.({ ...channel, settings: res.settings });
      showToast.success("Channel setting updated.");
    } catch (err) {
      showToast.error(err, "Failed to update setting.");
    } finally {
      setSavingSetting(false);
    }
  };

  const handleAddMembers = async () => {
    if (usersToAdd.length === 0) return;
    setAddingMembers(true);
    try {
      const res = await channelService.addMembers(
        channelId,
        usersToAdd.map((u) => u.id)
      );
      if (Array.isArray(res.added) && res.added.length > 0) {
        setChannel((prev) => ({
          ...prev,
          members: [...(prev?.members || []), ...res.added],
          memberCount: (prev?.memberCount || 0) + res.added.length,
        }));
      }
      setUsersToAdd([]);
      setShowAddPicker(false);
      showToast.success("Members added to channel.");
    } catch (err) {
      showToast.error(err, "Failed to add members.");
    } finally {
      setAddingMembers(false);
    }
  };

  const handleChangeRole = async (member, nextRole) => {
    setOpenMenuUserId(null);
    try {
      await channelService.changeMemberRole(channelId, member.userId, nextRole);
      setChannel((prev) => ({
        ...prev,
        myRole:
          nextRole === CHANNEL_ROLES.OWNER && String(prev?.myRole) === CHANNEL_ROLES.OWNER
            ? CHANNEL_ROLES.ADMIN
            : prev?.myRole,
        members: (prev?.members || []).map((m) => {
          if (String(m.userId) === String(member.userId)) return { ...m, role: nextRole };
          if (nextRole === CHANNEL_ROLES.OWNER && String(m.userId) === String(currentUserId)) {
            return { ...m, role: CHANNEL_ROLES.ADMIN };
          }
          return m;
        }),
      }));
      showToast.success(`Updated ${member.name}'s role to ${nextRole}.`);
    } catch (err) {
      showToast.error(err, "Failed to update role.");
    }
  };

  const handleRemoveMember = async (member) => {
    setOpenMenuUserId(null);
    try {
      await channelService.removeOrLeaveMember(channelId, member.userId);
      setChannel((prev) => ({
        ...prev,
        members: (prev?.members || []).filter(
          (m) => String(m.userId) !== String(member.userId)
        ),
      }));
      showToast.success(`${member.name} removed from channel.`);
    } catch (err) {
      showToast.error(err, "Failed to remove member.");
    }
  };

  const handleLeave = async () => {
    try {
      await channelService.removeOrLeaveMember(channelId, currentUserId);
      showToast.success("You left the channel.");
      onChannelLeft?.(channelId);
      onClose?.();
    } catch (err) {
      showToast.error(err, "Could not leave channel.");
    }
  };

  const handleDelete = async () => {
    if (!window.confirm(`Delete #${channel?.name}? This removes all messages permanently.`)) {
      return;
    }
    try {
      await channelService.deleteChannel(channelId);
      showToast.success("Channel deleted.");
      onChannelDeleted?.(channelId);
      onClose?.();
    } catch (err) {
      showToast.error(err, "Failed to delete channel.");
    }
  };

  const renderRoleBadge = (role) => {
    if (role === CHANNEL_ROLES.OWNER) {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
          <Crown size={10} />
          Owner
        </span>
      );
    }
    if (role === CHANNEL_ROLES.ADMIN) {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-primary border border-indigo-200">
          <Shield size={10} />
          Admin
        </span>
      );
    }
    return null;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm h-full bg-white shadow-2xl border-l border-slate-200 flex flex-col animate-in slide-in-from-right duration-200"
      >
        {/* Drawer Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-primary flex items-center justify-center shrink-0">
              <Hash size={18} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="text-sm font-bold text-slate-900 truncate">
                  Channel Details
                </h2>
                {(channel?.isAdminAccess || (!myRole && sysAdmin)) && (
                  <span className="px-1.5 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200 text-[9px] font-bold">
                    Admin access
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 truncate">
                #{channel?.name || "channel"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            aria-label="Close channel details"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {loading && !channel ? (
            <div className="flex items-center justify-center py-12 text-slate-400">
              <Loader2 size={20} className="animate-spin" />
            </div>
          ) : (
            <>
              {/* Channel Info Block */}
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 space-y-2.5">
                {isEditingInfo ? (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800"
                    />
                    <textarea
                      rows={2}
                      value={editDesc}
                      onChange={(e) => setEditDesc(e.target.value)}
                      placeholder="Add a description..."
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 resize-none"
                    />
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setIsEditingInfo(false)}
                        className="px-2.5 py-1 text-xs font-medium text-slate-500 hover:bg-slate-200/70 rounded-lg cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveInfo}
                        disabled={savingInfo}
                        className="px-2.5 py-1 text-xs font-bold bg-primary text-white rounded-lg inline-flex items-center gap-1 cursor-pointer"
                      >
                        {savingInfo ? <Loader2 size={11} className="animate-spin" /> : <Check size={11} />}
                        Save
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 truncate">
                        #{channel?.name}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                        {channel?.description || "No description set."}
                      </p>
                    </div>
                    {canEditInfo && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditName(channel?.name || "");
                          setEditDesc(channel?.description || "");
                          setIsEditingInfo(true);
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-primary hover:bg-white transition-colors shrink-0 cursor-pointer"
                        title="Edit channel info"
                      >
                        <Pencil size={13} />
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Channel Settings Section */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <Settings size={13} />
                  <span>Channel Settings</span>
                </div>
                <div className="rounded-2xl border border-slate-100 divide-y divide-slate-100 overflow-hidden">
                  {[
                    {
                      key: "onlyAdminsCanSend",
                      label: "Only admins can send messages",
                      desc: "Restricts messaging to admins and owner.",
                    },
                    {
                      key: "onlyAdminsCanEditInfo",
                      label: "Only admins can edit info",
                      desc: "Name and description changes require admin.",
                    },
                    {
                      key: "onlyAdminsCanAddMembers",
                      label: "Only admins can add members",
                      desc: "Only admins and owner can invite users.",
                    },
                    {
                      key: "isPrivate",
                      label: "Private channel",
                      desc: "Hidden from non-members (except system admins).",
                    },
                  ].map((item) => {
                    const checked = Boolean(settings[item.key]);
                    return (
                      <div
                        key={item.key}
                        className="px-3.5 py-3 flex items-center justify-between gap-3 bg-white"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-800">
                            {item.label}
                          </p>
                          <p className="text-[11px] text-slate-400">{item.desc}</p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={checked}
                          disabled={!canEditSettings || savingSetting}
                          onClick={() => handleToggleSetting(item.key)}
                          className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors ${
                            checked ? "bg-primary" : "bg-slate-200"
                          } ${
                            canEditSettings ? "cursor-pointer" : "opacity-50 cursor-not-allowed"
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                              checked ? "translate-x-4" : "translate-x-0"
                            }`}
                          />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Pending Join Requests (Admins/Owner/System Admin only) */}
              {canManageJoinRequests && joinRequests.length > 0 && (
                <div className="space-y-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-amber-600">
                    Join Requests ({joinRequests.length})
                  </span>
                  <div className="space-y-1.5">
                    {joinRequests.map((reqUser) => (
                      <div
                        key={reqUser.userId}
                        className="flex items-center gap-2.5 p-2 rounded-xl bg-amber-50/50 border border-amber-100"
                      >
                        <Avatar src={reqUser.avatar} name={reqUser.name} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-slate-800 truncate">
                            {reqUser.name}
                          </p>
                          <p className="text-[11px] text-slate-400 truncate">
                            {reqUser.email}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleJoinRequestDecision(reqUser, true)}
                            className="px-2 py-1 rounded-lg bg-emerald-600 text-white text-[10px] font-bold hover:bg-emerald-700 cursor-pointer"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => handleJoinRequestDecision(reqUser, false)}
                            className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-slate-600 text-[10px] font-bold hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Members Section */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Members ({members.length})
                  </span>
                  {canAddMembers && (
                    <button
                      type="button"
                      onClick={() => setShowAddPicker((prev) => !prev)}
                      className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline cursor-pointer"
                    >
                      <UserPlus size={13} />
                      <span>{showAddPicker ? "Close" : "Add Members"}</span>
                    </button>
                  )}
                </div>

                {showAddPicker && canAddMembers && (
                  <div className="p-3 rounded-xl bg-indigo-50/50 border border-indigo-100 space-y-2.5">
                    <MemberSearchPicker
                      channelId={channelId}
                      selectedUsers={usersToAdd}
                      onChange={setUsersToAdd}
                      placeholder="Search users to add..."
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleAddMembers}
                        disabled={addingMembers || usersToAdd.length === 0}
                        className="px-3 py-1.5 rounded-lg text-xs font-bold bg-primary text-white disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
                      >
                        {addingMembers && <Loader2 size={11} className="animate-spin" />}
                        <span>Add ({usersToAdd.length})</span>
                      </button>
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  {members.map((member) => {
                    const isMe = String(member.userId) === String(currentUserId);
                    const canPromote = canPerform(
                      userObj,
                      membershipObj,
                      CHANNEL_ACTIONS.PROMOTE_ADMIN,
                      channel,
                      member.role
                    );
                    const canDemote = canPerform(
                      userObj,
                      membershipObj,
                      CHANNEL_ACTIONS.DEMOTE_ADMIN,
                      channel,
                      member.role
                    );
                    const canRemove =
                      !isMe &&
                      canPerform(
                        userObj,
                        membershipObj,
                        CHANNEL_ACTIONS.REMOVE_MEMBER,
                        channel,
                        member.role
                      );
                    const canTransfer =
                      !isMe &&
                      canPerform(
                        userObj,
                        membershipObj,
                        CHANNEL_ACTIONS.TRANSFER_OWNERSHIP,
                        channel
                      );
                    const hasMenu = canPromote || canDemote || canRemove || canTransfer;

                    return (
                      <div
                        key={member.userId}
                        className="relative flex items-center gap-2.5 p-2 rounded-xl hover:bg-slate-50 transition-colors"
                      >
                        <Avatar src={member.avatar} name={member.name} size="sm" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <p className="text-xs font-semibold text-slate-800 truncate">
                              {member.name} {isMe && <span className="text-slate-400">(You)</span>}
                            </p>
                            {renderRoleBadge(member.role)}
                          </div>
                          <p className="text-[11px] text-slate-400 truncate">
                            {member.email}
                          </p>
                        </div>

                        {hasMenu && (
                          <div className="relative">
                            <button
                              type="button"
                              onClick={() =>
                                setOpenMenuUserId((prev) =>
                                  prev === member.userId ? null : member.userId
                                )
                              }
                              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
                              aria-label={`Actions for ${member.name}`}
                            >
                              <MoreVertical size={14} />
                            </button>

                            {openMenuUserId === member.userId && (
                              <div className="absolute right-0 top-8 z-30 w-44 bg-white rounded-xl border border-slate-200 shadow-lg py-1 text-xs">
                                {canPromote && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleChangeRole(member, CHANNEL_ROLES.ADMIN)
                                    }
                                    className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-slate-50 text-slate-700 cursor-pointer"
                                  >
                                    <Shield size={13} className="text-primary" />
                                    Make admin
                                  </button>
                                )}
                                {canDemote && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleChangeRole(member, CHANNEL_ROLES.MEMBER)
                                    }
                                    className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-slate-50 text-slate-700 cursor-pointer"
                                  >
                                    <ShieldOff size={13} className="text-amber-600" />
                                    Remove admin
                                  </button>
                                )}
                                {canTransfer && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleChangeRole(member, CHANNEL_ROLES.OWNER)
                                    }
                                    className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-slate-50 text-purple-700 cursor-pointer"
                                  >
                                    <ArrowRightLeft size={13} />
                                    Transfer ownership
                                  </button>
                                )}
                                {canRemove && (
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveMember(member)}
                                    className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-rose-50 text-rose-600 cursor-pointer"
                                  >
                                    <UserMinus size={13} />
                                    Remove from channel
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/70 space-y-2">
          {canLeave && (
            <button
              type="button"
              onClick={handleLeave}
              className="w-full py-2 px-3 rounded-xl text-xs font-bold text-rose-600 bg-white border border-rose-200 hover:bg-rose-50 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <LogOut size={13} />
              Leave Channel
            </button>
          )}
          {canDeleteChannel && (
            <button
              type="button"
              onClick={handleDelete}
              className="w-full py-2 px-3 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Trash2 size={13} />
              Delete Channel
            </button>
          )}
          {myRole === CHANNEL_ROLES.OWNER && (
            <p className="text-[11px] text-center text-slate-400">
              Transfer ownership before leaving this channel.
            </p>
          )}
        </div>
      </aside>
    </div>
  );
};

export default ChannelInfoDrawer;
