import React from "react";
import {
  HardDrive,
  FolderOpen,
  Users,
  Clock,
  Star,
  Trash2,
  FolderKanban,
  Plus,
  Upload,
} from "lucide-react";
import { ProgressBar } from "../../../shared/components/ui/ProgressBar.jsx";

const DRIVE_NAV_ITEMS = [
  { id: "my-files", label: "My Files", icon: FolderOpen },
  { id: "projects", label: "Project Documents", icon: FolderKanban },
  { id: "shared", label: "Shared with Me", icon: Users },
  { id: "recent", label: "Recent Files", icon: Clock },
  { id: "starred", label: "Starred", icon: Star },
  { id: "trash", label: "Trash", icon: Trash2 },
];

export const DriveSidebar = ({
  activeView,
  activeProjectId,
  projects = [],
  storage = null,
  canCreateHere = true,
  canUploadHere = true,
  onSelectView,
  onSelectProject,
  onNewFolder,
  onUploadClick,
}) => {
  const usedFormatted = storage?.usedFormatted || "0 B";
  const quotaFormatted = storage?.quotaFormatted || "50 GB";
  const percentage = Number(storage?.percentageUsed || 0);

  return (
    <aside className="w-full lg:w-64 shrink-0 space-y-4">
      {/* Primary Action Card */}
      <div className="bg-white rounded-3xl p-4 border border-slate-100 shadow-card space-y-3">
        <div className="grid grid-cols-2 lg:grid-cols-1 gap-2">
          <button
            type="button"
            disabled={!canUploadHere}
            onClick={onUploadClick}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-primary hover:bg-primary-hover text-white text-xs font-bold shadow-md shadow-indigo-100 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Upload size={15} />
            <span>Upload Files</span>
          </button>

          <button
            type="button"
            disabled={!canCreateHere}
            onClick={onNewFolder}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200/80 text-xs font-bold transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Plus size={15} />
            <span>Create Folder</span>
          </button>
        </div>

        {/* Main Navigation */}
        <nav className="pt-2.5 pb-2.5 mb-1 lg:pt-2 lg:pb-0 lg:mb-0 border-t border-slate-100 flex lg:flex-col gap-1.5 lg:gap-1 overflow-x-auto lg:overflow-visible">
          {DRIVE_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive =
              activeView === item.id && !(item.id === "projects" && activeProjectId);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                className={`shrink-0 lg:w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  isActive
                    ? "bg-primary/10 text-primary font-bold"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <Icon
                  size={16}
                  className={isActive ? "text-primary" : "text-slate-400"}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Project Workspaces Quick List */}
      {projects.length > 0 && (
        <div className="bg-white rounded-3xl p-4 border border-slate-100 shadow-card space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Project Workspaces
            </span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
              {projects.length}
            </span>
          </div>
          <div className="space-y-1 max-h-56 overflow-y-auto pr-0.5">
            {projects.map((p) => {
              const pid = p.id || p._id;
              const isSelected = activeProjectId === pid;
              return (
                <button
                  key={pid}
                  type="button"
                  onClick={() => onSelectProject(pid)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left text-xs transition-all cursor-pointer ${
                    isSelected
                      ? "bg-indigo-50 text-primary font-bold"
                      : "text-slate-600 hover:bg-slate-50 font-medium"
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: p.color || "#4361EE" }}
                  />
                  <span className="truncate flex-1">{p.name}</span>
                  <span className="text-[10px] text-slate-400 font-semibold shrink-0">
                    {p.filesCount ?? 0}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Storage Quota Card */}
      <div className="bg-white rounded-3xl p-4 border border-slate-100 shadow-card space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-indigo-50 text-primary">
              <HardDrive size={15} />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-800">Storage</p>
              <p className="text-[10px] text-slate-400 font-medium">
                {storage?.totalFilesCount || 0} active files
              </p>
            </div>
          </div>
          <span className="text-[11px] font-bold text-primary">
            {percentage}%
          </span>
        </div>
        <ProgressBar progress={percentage} color="indigo" height="h-1.5" />
        <p className="text-[11px] text-slate-500 font-medium">
          <span className="font-bold text-slate-700">{usedFormatted}</span> of{" "}
          {quotaFormatted} used
        </p>
      </div>
    </aside>
  );
};

export default DriveSidebar;
