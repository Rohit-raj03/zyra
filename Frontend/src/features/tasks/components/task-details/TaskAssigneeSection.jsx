import React from "react";
import { Users } from "lucide-react";
import { MemberSelector } from "../../../../shared/components/ui/MemberSelector.jsx";
import { Avatar } from "../../../../shared/components/ui/Avatar.jsx";
import { MemberRoleChip, getRoleTagConfig } from "../../../projects/components/MemberRoleChip.jsx";

const toRoleList = (val) => {
  if (!val) return [];
  if (Array.isArray(val)) {
    return val
      .map((item) => (typeof item === "string" ? item.trim() : ""))
      .filter(Boolean);
  }
  if (typeof val === "string") {
    return val
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
};

const SYSTEM_ROLES = new Set(["admin", "manager", "member", "owner", "viewer"]);

const dedupeNonSystemRoles = (roles = []) => {
  const seen = new Set();
  const result = [];
  for (const r of roles) {
    const cleaned = String(r || "").replace(/^#/, "").trim();
    if (!cleaned) continue;
    const rawKey = cleaned.toLowerCase();
    if (SYSTEM_ROLES.has(rawKey)) continue;
    const label = getRoleTagConfig(cleaned).label || cleaned;
    const key = label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(label);
  }
  return result;
};

/**
 * Resolves the role tag(s) assigned on this specific task.
 * Priority:
 * 1. Explicit per-assignee custom roles saved on the task (taskRoles / tags / projectRoles / projectRole).
 * 2. Intersection of task.tags with this member's project roles.
 * 3. Member's profile jobTitle (fallback for legacy tasks created before per-assignee roles were saved).
 * - Never dumps all roles from the parent project.
 * - Never includes system roles (admin, manager, member, owner, viewer).
 */
const resolveTaskAssignedRoles = (member, projectMember, taskTags = []) => {
  // 1. Explicit per-assignee role tags saved on the task assignee object
  const directTaskRoles = dedupeNonSystemRoles([
    ...toRoleList(member?.taskRoles),
    ...toRoleList(member?.tags),
    ...toRoleList(member?.projectRoles),
    ...toRoleList(member?.projectRole),
  ]);
  if (directTaskRoles.length > 0) return directTaskRoles;

  // 2. Match task-level tags against this member's project roles (intersection only)
  const normalizedTaskTags = new Set(
    dedupeNonSystemRoles(toRoleList(taskTags)).map((t) => t.toLowerCase())
  );
  if (normalizedTaskTags.size > 0) {
    const memberProjectRoles = dedupeNonSystemRoles([
      ...toRoleList(projectMember?.tags),
      ...toRoleList(projectMember?.projectRoles),
      ...toRoleList(projectMember?.projectRole),
    ]);
    const matched = memberProjectRoles.filter((role) =>
      normalizedTaskTags.has(role.toLowerCase())
    );
    if (matched.length > 0) return matched;
  }

  // 3. Fallback to user profile jobTitle (never system role)
  const jobTitle = dedupeNonSystemRoles([
    member?.jobTitle,
    member?.user?.jobTitle,
    projectMember?.jobTitle,
    projectMember?.user?.jobTitle,
  ]);
  return jobTitle;
};

/**
 * Feature Subcomponent: TaskAssigneeSection
 * Layer: features/tasks/components/task-details/
 * Responsibility: Task assignee section in Task Details modal/page.
 * - Default View Mode: Read-only presentation of assigned team members with avatars and task-assigned role chips.
 * - Edit Mode: Interactive MemberSelector for assigning or removing contributors.
 */
export const TaskAssigneeSection = ({
  assignees = [],
  effectiveMembers = [],
  taskTags = [],
  isEditing = false,
  onUpdateAssignees,
  onToggleAssignee,
  onRemoveAssignee,
}) => {
  const handleChange = (newAssignees) => {
    if (onUpdateAssignees) {
      onUpdateAssignees(newAssignees);
      return;
    }

    const prevIds = new Set(
      assignees.map((a) => (a.id || a._id || a.user?._id || a.user)?.toString())
    );
    const newIds = new Set(
      newAssignees.map((a) => (a.id || a._id || a.user?._id || a.user)?.toString())
    );

    // Any newly added?
    newAssignees.forEach((member) => {
      const id = (member.id || member._id || member.user?._id || member.user)?.toString();
      if (!prevIds.has(id)) {
        onToggleAssignee?.(member);
      }
    });

    // Any removed?
    assignees.forEach((member) => {
      const id = (member.id || member._id || member.user?._id || member.user)?.toString();
      if (!newIds.has(id)) {
        onRemoveAssignee?.(member.id || member._id);
      }
    });
  };

  // 1. Read-Only View Mode (Default)
  if (!isEditing) {
    return (
      <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Users size={15} className="text-primary" />
            <span className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Assigned Employees ({assignees.length})
            </span>
            <span className="text-[10px] font-bold uppercase text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded-md">
              Team
            </span>
          </div>
        </div>

        {assignees.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {assignees.map((member, idx) => {
              const memId =
                member.user?._id ||
                member.user?.id ||
                member.id ||
                member._id ||
                member.user ||
                `mem-${idx}`;
              const memIdStr = String(memId);
              const matchedProjectMember = effectiveMembers.find((em) => {
                const emId = String(
                  em.userId || em.user?._id || em.user?.id || em.id || em._id || em.user || ""
                );
                return emId && emId === memIdStr;
              });
              const name =
                member.name ||
                member.user?.name ||
                matchedProjectMember?.name ||
                "Member";
              const username =
                member.username ||
                member.user?.username ||
                matchedProjectMember?.username ||
                "";
              const roleList = resolveTaskAssignedRoles(
                member,
                matchedProjectMember,
                taskTags
              );
              const avatar =
                member.avatar ||
                member.user?.avatar ||
                matchedProjectMember?.avatar;

              return (
                <div
                  key={memId}
                  className="p-3 rounded-xl bg-slate-50/80 border border-slate-100 min-w-0"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar
                      src={avatar}
                      name={name}
                      size="sm"
                      className="ring-1 ring-slate-200 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-800 truncate">
                        {name}
                      </p>
                      {username && (
                        <p className="text-[11px] text-slate-400 truncate">
                          @{username}
                        </p>
                      )}
                    </div>
                  </div>
                  {roleList.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-2 mt-2 border-t border-slate-200/60">
                      {roleList.map((r) => (
                        <MemberRoleChip
                          key={r}
                          tag={r}
                          removable={false}
                          maxWidthClass="max-w-36"
                        />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-3.5 bg-slate-50 rounded-xl text-center border border-dashed border-slate-200">
            <p className="text-xs text-slate-400 font-medium">
              No employees assigned to this task.
            </p>
          </div>
        )}
      </div>
    );
  }

  // 2. Edit Mode (Interactive MemberSelector)
  return (
    <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs">
      <MemberSelector
        value={assignees}
        onChange={handleChange}
        availableMembers={effectiveMembers}
        label="Assigned Employees"
        countLabel="assigned"
        placeholder="Search employees by name, email, or role to assign..."
        emptyMessage="No employees assigned to this task. Search above to assign contributors."
        defaultRole="Contributor"
        showRoles={true}
      />
    </div>
  );
};

export default TaskAssigneeSection;
