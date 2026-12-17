import React, { useState, useEffect, useMemo, useRef } from "react";
import { Shield, Users, Loader2, Trash2, Search, X, Check, Plus } from "lucide-react";
import { Modal } from "../../../shared/components/ui/Modal.jsx";
import { Button } from "../../../shared/components/ui/Button.jsx";
import { Avatar } from "../../../shared/components/ui/Avatar.jsx";
import { fileService } from "../services/file.service.js";
import { projectService } from "../../projects/services/project.service.js";
import { teamService } from "../../team/services/team.service.js";
import { useAuth } from "../../auth/hooks/useAuth.js";
import { PERMISSION_LABELS } from "../utils/fileHelpers.js";
import { showToast } from "../../../shared/utils/toast.js";

const DEFAULT_ROLE_OVERRIDES = {
  Member: {
    canView: true,
    canUpload: true,
    canCreateFolder: true,
    canEdit: true,
    canRename: true,
    canMove: true,
    canDelete: false,
    canDownload: true,
    canShare: false,
    canRestore: false,
    canManagePermissions: false,
  },
  Viewer: {
    canView: true,
    canUpload: false,
    canCreateFolder: false,
    canEdit: false,
    canRename: false,
    canMove: false,
    canDelete: false,
    canDownload: false,
    canShare: false,
    canRestore: false,
    canManagePermissions: false,
  },
};

const normalizeMemberEntry = (m) => ({
  id: (m.user?._id || m.user?.id || m.id || m._id)?.toString() || "",
  name: m.name || m.user?.name || "Member",
  username: m.username || m.user?.username || "",
  email: m.email || m.user?.email || "",
  avatar: m.avatar || m.user?.avatar || "",
  role: m.role || m.jobTitle || m.user?.jobTitle || "",
});

const mergeUniqueUsers = (prev, incoming, excludeUserId = "") => {
  const map = new Map();
  for (const item of [...prev, ...incoming]) {
    if (!item?.id) continue;
    if (excludeUserId && item.id === excludeUserId) continue;
    if (!map.has(item.id)) map.set(item.id, item);
  }
  return Array.from(map.values());
};

export const SharePermissionsModal = ({ resource, onClose, onSaved }) => {
  const { user: currentUser } = useAuth();
  const currentUserId = (currentUser?.id || currentUser?._id)?.toString() || "";

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [visibility, setVisibility] = useState("project_members");
  const [inheritParentPermissions, setInheritParentPermissions] = useState(true);
  const [roleOverrides, setRoleOverrides] = useState([]);
  const [sharedWith, setSharedWith] = useState([]);
  const [eligibleUsers, setEligibleUsers] = useState([]);
  const [hasMoreRemoteUsers, setHasMoreRemoteUsers] = useState(false);
  const [memberSearch, setMemberSearch] = useState("");
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchingRemote, setSearchingRemote] = useState(false);
  const [activeRoleTab, setActiveRoleTab] = useState("Viewer");

  const searchContainerRef = useRef(null);

  const isFolder = resource?.resourceType === "folder";
  const resourceId = resource?.id || resource?._id;
  const projectId = resource?.projectId || resource?.project?.id || resource?.project?._id;

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target)
      ) {
        setIsSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (!resourceId) return;
    let active = true;

    const load = async () => {
      setLoading(true);
      try {
        const [permRes, usersRes] = await Promise.all([
          isFolder
            ? fileService.getFolderPermissions(resourceId)
            : fileService.getFilePermissions(resourceId),
          projectId
            ? projectService.getProjectMembers(projectId).catch(() => null)
            : teamService.getMembers({ limit: 100 }).catch(() => null),
        ]);

        if (!active) return;

        setVisibility(
          permRes.visibility || (projectId ? "project_members" : "private")
        );
        setInheritParentPermissions(permRes.inheritParentPermissions !== false);
        setRoleOverrides(Array.isArray(permRes.roleOverrides) ? permRes.roleOverrides : []);
        setSharedWith(
          (permRes.sharedWith || []).map((s) => {
            const uid = (s.user?._id || s.user?.id || s.user)?.toString() || "";
            return {
              userId: uid,
              user: typeof s.user === "object" ? s.user : { _id: uid, name: "Member" },
              permissions: { canView: true, canDownload: true, ...(s.permissions || {}) },
            };
          })
        );

        const rawMembers = projectId
          ? usersRes?.members || usersRes?.data || []
          : usersRes?.users || usersRes?.data || [];

        setHasMoreRemoteUsers(
          !projectId && Number(usersRes?.pagination?.totalPages || 1) > 1
        );

        setEligibleUsers(
          mergeUniqueUsers(
            [],
            rawMembers.map(normalizeMemberEntry),
            currentUserId
          )
        );
      } catch (err) {
        if (active) showToast.error(err, "Could not load sharing settings");
      } finally {
        if (active) setLoading(false);
      }
    };

    load();
    return () => {
      active = false;
    };
  }, [resourceId, isFolder, projectId, currentUserId]);

  // Remote search fallback for large personal workspaces (>100 users)
  useEffect(() => {
    const q = memberSearch.trim();
    if (projectId || !hasMoreRemoteUsers || q.length < 2) return undefined;

    let active = true;
    const timer = setTimeout(async () => {
      setSearchingRemote(true);
      try {
        const res = await teamService.getMembers({ search: q, limit: 50 });
        if (!active) return;
        const raw = res?.users || res?.data || [];
        setEligibleUsers((prev) =>
          mergeUniqueUsers(prev, raw.map(normalizeMemberEntry), currentUserId)
        );
      } catch {
        // Silent fallback to cached users
      } finally {
        if (active) setSearchingRemote(false);
      }
    }, 250);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [memberSearch, projectId, hasMoreRemoteUsers, currentUserId]);

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return eligibleUsers;
    return eligibleUsers.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q)
    );
  }, [eligibleUsers, memberSearch]);

  const sharedUserIdSet = useMemo(
    () => new Set(sharedWith.map((s) => s.userId?.toString())),
    [sharedWith]
  );

  const unaddedMatches = useMemo(
    () => filteredMembers.filter((u) => !sharedUserIdSet.has(u.id)),
    [filteredMembers, sharedUserIdSet]
  );

  if (!resource) return null;

  const defaultSharePerms = {
    canView: true,
    canDownload: true,
    canEdit: false,
    canRename: false,
    canDelete: false,
    canShare: false,
  };

  const handleToggleMemberShare = (user) => {
    if (!user?.id) return;
    const alreadyAdded = sharedUserIdSet.has(user.id);
    if (alreadyAdded) {
      setSharedWith((prev) => prev.filter((s) => s.userId !== user.id));
      return;
    }

    setSharedWith((prev) => [
      ...prev,
      {
        userId: user.id,
        user,
        permissions: { ...defaultSharePerms },
      },
    ]);
    if (!projectId && visibility === "private") {
      setVisibility("restricted");
    }
  };

  const handleAddAllMatching = () => {
    if (unaddedMatches.length === 0) return;
    setSharedWith((prev) => [
      ...prev,
      ...unaddedMatches.map((u) => ({
        userId: u.id,
        user: u,
        permissions: { ...defaultSharePerms },
      })),
    ]);
    if (!projectId && visibility === "private") {
      setVisibility("restricted");
    }
  };

  const getRolePermValue = (roleName, key) => {
    const existing = roleOverrides.find((r) => r.projectRole === roleName);
    if (existing?.permissions && typeof existing.permissions[key] === "boolean") {
      return existing.permissions[key];
    }
    return Boolean(DEFAULT_ROLE_OVERRIDES[roleName]?.[key]);
  };

  const toggleRolePerm = (roleName, key) => {
    setRoleOverrides((prev) => {
      const idx = prev.findIndex((r) => r.projectRole === roleName);
      const currentPerms =
        idx >= 0
          ? { ...(DEFAULT_ROLE_OVERRIDES[roleName] || {}), ...(prev[idx].permissions || {}) }
          : { ...(DEFAULT_ROLE_OVERRIDES[roleName] || {}) };
      const updatedPerms = { ...currentPerms, [key]: !currentPerms[key] };

      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { projectRole: roleName, permissions: updatedPerms };
        return next;
      }
      return [...prev, { projectRole: roleName, permissions: updatedPerms }];
    });
  };

  const toggleMemberPerm = (userId, key) => {
    setSharedWith((prev) =>
      prev.map((s) =>
        s.userId === userId
          ? {
              ...s,
              permissions: { ...s.permissions, [key]: !s.permissions?.[key] },
            }
          : s
      )
    );
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const payload = {
        visibility,
        inheritParentPermissions,
        ...(projectId ? { roleOverrides } : {}),
        sharedWith: sharedWith.map((s) => ({
          user: s.userId,
          permissions: s.permissions,
        })),
      };

      if (isFolder) {
        await fileService.updateFolderPermissions(resourceId, payload);
      } else {
        await fileService.updateFilePermissions(resourceId, payload);
      }

      showToast.success("Permissions and sharing updated");
      onSaved?.();
      onClose?.();
    } catch (err) {
      showToast.error(err, "Failed to update permissions");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={Boolean(resource)}
      onClose={onClose}
      title="Share & Permissions"
      subtitle={resource.name}
      icon={
        <div className="w-9 h-9 rounded-xl bg-indigo-50 text-primary flex items-center justify-center">
          <Shield size={18} />
        </div>
      }
      maxWidth="max-w-2xl"
    >
      {loading ? (
        <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-400">
          <Loader2 size={24} className="animate-spin text-primary" />
          <p className="text-xs font-medium">Loading access policy...</p>
        </div>
      ) : (
        <div className="space-y-5 text-xs">
          {/* Visibility & Inheritance */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <p className="font-bold text-slate-800">Access Visibility</p>
                <p className="text-[11px] text-slate-500">
                  {projectId
                    ? "Control which project members can view this resource"
                    : "Control who can access this personal resource"}
                </p>
              </div>
              <select
                value={visibility}
                onChange={(e) => setVisibility(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary"
              >
                {projectId && (
                  <option value="project_members">All Project Members</option>
                )}
                <option value="restricted">Restricted (Shared Members &amp; Admins Only)</option>
                <option value="private">Private (Owner &amp; Admins Only)</option>
              </select>
            </div>

            <label className="flex items-center gap-2.5 pt-2 border-t border-slate-200/70 cursor-pointer">
              <input
                type="checkbox"
                checked={inheritParentPermissions}
                onChange={(e) => setInheritParentPermissions(e.target.checked)}
                className="rounded border-slate-300 text-primary focus:ring-primary"
              />
              <span className="font-medium text-slate-700">
                Inherit permissions from parent folder
              </span>
            </label>
          </div>

          {/* Share with Specific Users (Project Members only for Project items) */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Users size={15} className="text-primary" />
              <h4 className="font-bold text-slate-800">
                Share with Specific {projectId ? "Project Members" : "Team Members"}
              </h4>
              {sharedWith.length > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-50 text-primary">
                  {sharedWith.length} added
                </span>
              )}
            </div>

            {/* Search & Multi-Select Member Picker (Project MemberSelector pattern) */}
            <div ref={searchContainerRef} className="space-y-2">
              <div className="relative">
                <Search
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                />
                <input
                  type="text"
                  value={memberSearch}
                  onChange={(e) => {
                    setMemberSearch(e.target.value);
                    setIsSearchOpen(true);
                  }}
                  onFocus={() => setIsSearchOpen(true)}
                  placeholder={
                    projectId
                      ? "Search project members by name, email, or role to add..."
                      : "Search team members by name, email, or username to add..."
                  }
                  className="w-full pl-9 pr-8 py-2 rounded-lg border border-slate-200 text-xs bg-white placeholder-slate-400 text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary shadow-2xs"
                />
                {memberSearch && (
                  <button
                    type="button"
                    onClick={() => {
                      setMemberSearch("");
                      setIsSearchOpen(true);
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                    aria-label="Clear member search"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              {isSearchOpen && (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-lg overflow-hidden">
                  <div className="flex items-center justify-between px-3 py-2 bg-slate-50/80 border-b border-slate-100 text-[10px] font-semibold text-slate-500">
                    <span className="flex items-center gap-1.5">
                      {searchingRemote && (
                        <Loader2 size={11} className="animate-spin text-primary" />
                      )}
                      <span>
                        Click members to select/add multiple ({filteredMembers.length} shown)
                      </span>
                    </span>
                    <div className="flex items-center gap-2">
                      {unaddedMatches.length > 1 && (
                        <button
                          type="button"
                          onClick={handleAddAllMatching}
                          className="text-primary font-bold hover:underline cursor-pointer"
                        >
                          Add all ({unaddedMatches.length})
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setIsSearchOpen(false)}
                        className="px-2 py-0.5 rounded-lg bg-slate-200/70 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                      >
                        Done
                      </button>
                    </div>
                  </div>

                  <div className="max-h-48 overflow-y-auto divide-y divide-slate-100">
                    {filteredMembers.length > 0 ? (
                      filteredMembers.map((user) => {
                        const alreadySelected = sharedUserIdSet.has(user.id);
                        return (
                          <button
                            key={user.id}
                            type="button"
                            onClick={() => handleToggleMemberShare(user)}
                            className={`w-full text-left flex items-center justify-between p-2.5 transition-colors cursor-pointer ${
                              alreadySelected
                                ? "bg-emerald-50/50 hover:bg-emerald-50"
                                : "hover:bg-indigo-50/50"
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0 pr-2">
                              <Avatar
                                src={user.avatar}
                                name={user.name}
                                email={user.email}
                                size="xs"
                                className="w-6 h-6 rounded-full shrink-0 ring-1 ring-slate-100"
                              />
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-slate-800 truncate">
                                  {user.name}
                                </p>
                                <p className="text-[10px] text-slate-400 truncate">
                                  {user.email || (user.username ? `@${user.username}` : "")}
                                  {user.role ? ` • ${user.role}` : ""}
                                </p>
                              </div>
                            </div>

                            {alreadySelected ? (
                              <span className="text-[10px] font-semibold text-emerald-600 flex items-center gap-1 shrink-0">
                                <Check size={12} strokeWidth={2.5} />
                                <span>Added</span>
                              </span>
                            ) : (
                              <span className="text-[11px] font-bold text-primary flex items-center gap-1 shrink-0">
                                <Plus size={12} strokeWidth={2.5} />
                                <span>Add</span>
                              </span>
                            )}
                          </button>
                        );
                      })
                    ) : (
                      <div className="p-3 text-center text-xs text-slate-400">
                        {memberSearch.trim()
                          ? `No members found matching "${memberSearch}"`
                          : "No eligible members available"}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {sharedWith.length > 0 ? (
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {sharedWith.map((entry) => (
                  <div
                    key={entry.userId}
                    className="p-3 rounded-2xl border border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar
                        src={entry.user?.avatar}
                        name={entry.user?.name}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="font-bold text-slate-800 truncate">
                          {entry.user?.name}
                        </p>
                        <p className="text-[10px] text-slate-400 truncate">
                          {entry.user?.email}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {["canDownload", "canEdit", "canRename", "canDelete", "canShare"].map(
                        (permKey) => (
                          <label
                            key={permKey}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-50 border border-slate-200 text-[10px] font-semibold text-slate-700 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={Boolean(entry.permissions?.[permKey])}
                              onChange={() => toggleMemberPerm(entry.userId, permKey)}
                              className="rounded border-slate-300 text-primary"
                            />
                            <span>{permKey.replace("can", "")}</span>
                          </label>
                        )
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setSharedWith((prev) =>
                            prev.filter((s) => s.userId !== entry.userId)
                          )
                        }
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        title="Remove user access"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-3 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 text-slate-400 text-xs font-medium">
                No members added yet. Search above to select and add multiple members.
              </div>
            )}
          </div>

          {/* Project Role Permission Overrides */}
          {projectId && (
            <div className="space-y-2.5 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-slate-800">
                  Project Role Permission Overrides
                </h4>
                <div className="flex gap-1 bg-slate-100 p-1 rounded-xl">
                  {["Viewer", "Member"].map((roleTab) => (
                    <button
                      key={roleTab}
                      type="button"
                      onClick={() => setActiveRoleTab(roleTab)}
                      className={`px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-all ${
                        activeRoleTab === roleTab
                          ? "bg-white text-primary shadow-xs"
                          : "text-slate-600"
                      }`}
                    >
                      {roleTab === "Member" ? "Contributor (Member)" : "Viewer"}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {PERMISSION_LABELS.map((p) => {
                  const checked = getRolePermValue(activeRoleTab, p.key);
                  return (
                    <label
                      key={p.key}
                      className="flex items-start gap-2.5 p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleRolePerm(activeRoleTab, p.key)}
                        className="mt-0.5 rounded border-slate-300 text-primary focus:ring-primary"
                      />
                      <div>
                        <span className="font-bold text-slate-800 block">
                          {p.label}
                        </span>
                        <span className="text-[10px] text-slate-400">{p.desc}</span>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <Button type="button" variant="secondary" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="button" size="sm" disabled={saving} onClick={handleSave}>
              {saving ? "Saving..." : "Save Permissions"}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
};

export default SharePermissionsModal;
