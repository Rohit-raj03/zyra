import React, { useState, useEffect } from 'react';
import {
  Building2,
  Shield,
  Download,
  Save,
  CheckCircle2,
  Loader2,
} from 'lucide-react';

const EMPTY_SETTINGS = {
  orgName: '',
  domain: '',
  timezone: '',
  enforce2FA: false,
  sessionTimeout: '12 Hours',
  retentionDays: '90 Days',
};

/**
 * Feature Component: AdminOrgSettings
 * Layer: features/admin/components/
 * Responsibility: Server-persisted organization administration settings, security policies, and live workspace archival export.
 */
export const AdminOrgSettings = ({
  initialSettings = null,
  onSaveSettings,
  onExportWorkspace,
}) => {
  const [settings, setSettings] = useState(() => ({
    ...EMPTY_SETTINGS,
    ...(initialSettings || {}),
  }));
  const [savedNotice, setSavedNotice] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    if (initialSettings && typeof initialSettings === 'object') {
      setSettings((prev) => ({ ...prev, ...initialSettings }));
    }
  }, [initialSettings]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    try {
      await onSaveSettings?.(settings);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    } finally {
      setIsSaving(false);
    }
  };

  const handleExport = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      await onExportWorkspace?.();
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6 max-w-4xl">
      <div>
        <h2 className="text-base font-bold text-slate-900">
          Organization &amp; System Settings
        </h2>
        <p className="text-xs text-slate-400 mt-0.5">
          Configure root parameters, corporate domains, and workspace authentication rules stored on the server.
        </p>
      </div>

      {savedNotice && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-100 text-emerald-800 text-xs font-semibold flex items-center gap-2.5 animate-in fade-in">
          <CheckCircle2 size={16} className="text-emerald-500" />
          <span>Organization settings saved to server successfully.</span>
        </div>
      )}

      {/* General Org Profile Card */}
      <div className="p-6 bg-white rounded-3xl border border-slate-100/90 shadow-sm space-y-4 text-xs">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
          <Building2 size={16} className="text-primary" />
          <h3 className="font-bold text-slate-800">Company Identity</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="font-bold text-slate-700">Organization Name</label>
            <input
              type="text"
              value={settings.orgName || ''}
              onChange={(e) =>
                setSettings({ ...settings, orgName: e.target.value })
              }
              placeholder="Enter organization name"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
            />
          </div>

          <div className="space-y-1">
            <label className="font-bold text-slate-700">Allowed Email Domain</label>
            <input
              type="text"
              value={settings.domain || ''}
              onChange={(e) =>
                setSettings({ ...settings, domain: e.target.value })
              }
              placeholder="e.g. company.com"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
            />
          </div>

          <div className="space-y-1">
            <label className="font-bold text-slate-700">System Timezone</label>
            <input
              type="text"
              value={settings.timezone || ''}
              onChange={(e) =>
                setSettings({ ...settings, timezone: e.target.value })
              }
              placeholder="e.g. Asia/Kolkata (GMT+05:30)"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
            />
          </div>

          <div className="space-y-1">
            <label className="font-bold text-slate-700">Session Timeout</label>
            <select
              value={settings.sessionTimeout || '12 Hours'}
              onChange={(e) =>
                setSettings({ ...settings, sessionTimeout: e.target.value })
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white font-medium"
            >
              <option value="4 Hours">4 Hours</option>
              <option value="8 Hours">8 Hours</option>
              <option value="12 Hours">12 Hours</option>
              <option value="24 Hours">24 Hours</option>
              <option value="7 Days">7 Days</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="font-bold text-slate-700">Audit Log Retention</label>
            <select
              value={settings.retentionDays || '90 Days'}
              onChange={(e) =>
                setSettings({ ...settings, retentionDays: e.target.value })
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white font-medium"
            >
              <option value="30 Days">30 Days</option>
              <option value="90 Days">90 Days</option>
              <option value="180 Days">180 Days</option>
              <option value="1 Year">1 Year</option>
            </select>
          </div>
        </div>
      </div>

      {/* Security Policies */}
      <div className="p-6 bg-white rounded-3xl border border-slate-100/90 shadow-sm space-y-4 text-xs">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
          <Shield size={16} className="text-purple-600" />
          <h3 className="font-bold text-slate-800">Security &amp; Authentication Policy</h3>
        </div>

        <div className="space-y-3">
          <label className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 border border-slate-100 cursor-pointer">
            <div>
              <p className="font-bold text-slate-900">Enforce Two-Factor Authentication (2FA)</p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Require all project managers and contributors to configure an authenticator app.
              </p>
            </div>
            <input
              type="checkbox"
              checked={Boolean(settings.enforce2FA)}
              onChange={(e) =>
                setSettings({ ...settings, enforce2FA: e.target.checked })
              }
              className="w-4 h-4 rounded text-primary focus:ring-primary cursor-pointer"
            />
          </label>
        </div>
      </div>

      {/* Backup & Export */}
      <div className="p-6 bg-white rounded-3xl border border-slate-100/90 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
        <div>
          <h3 className="font-bold text-slate-900">Data Snapshot &amp; Backup</h3>
          <p className="text-slate-400 mt-0.5">
            Download a live JSON archive of all projects, users, tasks, and audit logs from the server.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExport}
          disabled={isExporting}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 font-semibold text-slate-700 hover:bg-slate-50 transition-colors shrink-0 cursor-pointer disabled:opacity-50"
        >
          {isExporting ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
          <span>{isExporting ? 'Exporting...' : 'Export Workspace Data'}</span>
        </button>
      </div>

      {/* Submit Button */}
      <div className="flex justify-end">
        <button
          type="submit"
          disabled={isSaving}
          className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-primary hover:bg-primary-hover active:scale-98 text-white text-xs font-bold shadow-md shadow-indigo-100 transition-all cursor-pointer disabled:opacity-60"
        >
          {isSaving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
          <span>{isSaving ? 'Saving...' : 'Save Organization Settings'}</span>
        </button>
      </div>
    </form>
  );
};

export default AdminOrgSettings;
