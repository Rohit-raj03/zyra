import React, { useState, useEffect } from 'react';
import { FolderKanban, CheckSquare, Loader2, AlertCircle } from 'lucide-react';
import { Badge } from '../../../shared/components/ui/Badge.jsx';
import { Modal } from '../../../shared/components/ui/Modal.jsx';
import { Avatar } from '../../../shared/components/ui/Avatar.jsx';
import { adminService } from '../services/admin.service.js';
import { formatDate } from '../../../shared/utils/formatDate.js';

/**
 * Feature Subcomponent: AdminUserDetailsModal
 * Layer: features/admin/components/
 * Responsibility: Modal dialog presenting profile details plus permitted projects and tasks for a selected member.
 */
export const AdminUserDetailsModal = ({ user, onClose }) => {
  const [workData, setWorkData] = useState({ projects: [], tasks: [] });
  const [loadingWork, setLoadingWork] = useState(false);

  const targetUserId = user?.id || user?._id;

  useEffect(() => {
    if (!targetUserId) {
      setWorkData({ projects: [], tasks: [] });
      return;
    }
    let cancelled = false;
    setLoadingWork(true);
    adminService
      .getUserWork(targetUserId)
      .then((res) => {
        if (!cancelled) {
          setWorkData({
            projects: Array.isArray(res?.projects) ? res.projects : [],
            tasks: Array.isArray(res?.tasks) ? res.tasks : [],
          });
        }
      })
      .catch(() => {
        if (!cancelled) setWorkData({ projects: [], tasks: [] });
      })
      .finally(() => {
        if (!cancelled) setLoadingWork(false);
      });

    return () => {
      cancelled = true;
    };
  }, [targetUserId]);

  if (!user) return null;

  return (
    <Modal
      isOpen={Boolean(user)}
      onClose={onClose}
      title="User Profile Details"
      maxWidth="max-w-lg"
      bodyClassName="p-6 space-y-5 max-h-[82vh] overflow-y-auto"
    >
      <div className="text-center space-y-2">
        <Avatar
          src={user.avatar}
          name={user.name}
          size="xl"
          className="mx-auto ring-4 ring-indigo-50 shadow-xs"
        />
        <h4 className="text-base font-bold text-slate-900">{user.name}</h4>
        <p className="text-xs text-slate-500">
          @{user.username || user.displayUsername || (user.email ? user.email.split('@')[0] : 'user')}
        </p>
        <div className="flex items-center justify-center gap-2 pt-1">
          <Badge variant={user.role === 'Admin' ? 'danger' : 'primary'}>
            {user.role}
          </Badge>
          <Badge variant={user.status === 'active' ? 'success' : 'default'}>
            {user.status}
          </Badge>
        </div>
      </div>

      <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 space-y-2.5 text-xs">
        <div className="flex justify-between gap-3">
          <span className="text-slate-400">Email:</span>
          <span className="font-semibold text-slate-800">{user.email}</span>
        </div>
        <div className="flex justify-between gap-3">
          <span className="text-slate-400">Department:</span>
          <span className="font-semibold text-slate-800 capitalize">{user.department || 'General'}</span>
        </div>
        <div className="flex justify-between gap-3">
          <span className="text-slate-400">Job Title:</span>
          <span className="font-semibold text-slate-800">{user.jobTitle || 'Member'}</span>
        </div>
        {user.responsibility && (
          <div className="flex justify-between gap-3">
            <span className="text-slate-400">Business Role:</span>
            <span className="font-semibold text-slate-800">{user.responsibility}</span>
          </div>
        )}
        {user.phone && (
          <div className="flex justify-between gap-3">
            <span className="text-slate-400">Phone:</span>
            <span className="font-semibold text-slate-800">{user.phone}</span>
          </div>
        )}
        {user.location && (
          <div className="flex justify-between gap-3">
            <span className="text-slate-400">Location:</span>
            <span className="font-semibold text-slate-800">{user.location}</span>
          </div>
        )}
        <div className="flex justify-between gap-3">
          <span className="text-slate-400">Last Active:</span>
          <span className="font-semibold text-slate-800">{user.lastActive}</span>
        </div>
        <div className="flex justify-between gap-3">
          <span className="text-slate-400">Joined Organization:</span>
          <span className="font-semibold text-slate-800">{user.joinedDate || '—'}</span>
        </div>
      </div>

      {/* Permitted Employee Projects & Tasks */}
      <div className="space-y-3">
        <h5 className="text-xs font-bold uppercase tracking-wider text-slate-400">
          Projects &amp; Tasks in Scope
        </h5>

        {loadingWork ? (
          <div className="flex items-center justify-center py-6 text-xs text-slate-400 gap-2">
            <Loader2 size={14} className="animate-spin text-primary" />
            <span>Loading projects &amp; tasks...</span>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="p-3.5 rounded-2xl bg-slate-50/70 border border-slate-100 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                <FolderKanban size={13} className="text-primary" />
                <span>Projects ({workData.projects.length})</span>
              </div>
              {workData.projects.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {workData.projects.map((p) => (
                    <span
                      key={p.id || p._id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white border border-slate-200 text-[11px] font-semibold text-slate-700"
                    >
                      <span>{p.name}</span>
                      <span className="text-[10px] text-slate-400">
                        {p.progress ?? 0}%
                      </span>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-slate-400">No permitted projects assigned.</p>
              )}
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50/70 border border-slate-100 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                <CheckSquare size={13} className="text-primary" />
                <span>Recent Tasks ({workData.tasks.length})</span>
              </div>
              {workData.tasks.length > 0 ? (
                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                  {workData.tasks.slice(0, 8).map((t) => (
                    <div
                      key={t.id || t._id}
                      className="flex items-center justify-between gap-2 p-2 rounded-xl bg-white border border-slate-100 text-[11px]"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-800 truncate">{t.title}</p>
                        <span className="text-[10px] text-slate-400">
                          {t.projectName}
                          {t.dueDate ? ` • Due ${formatDate(t.dueDate)}` : ''}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {t.isOverdue && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded-full">
                            <AlertCircle size={10} /> Overdue
                          </span>
                        )}
                        <Badge variant="default">{(t.status || 'TODO').replace(/_/g, ' ')}</Badge>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-slate-400">No permitted tasks assigned.</p>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="pt-2 flex justify-end">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 transition-colors cursor-pointer"
        >
          Close
        </button>
      </div>
    </Modal>
  );
};

export default AdminUserDetailsModal;
