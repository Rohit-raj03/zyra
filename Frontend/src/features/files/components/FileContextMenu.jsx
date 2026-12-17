import React, { useState, useRef, useEffect } from "react";
import {
  MoreVertical,
  Eye,
  Download,
  Edit3,
  FolderInput,
  Star,
  Share2,
  History,
  Activity,
  Trash2,
  RotateCcw,
} from "lucide-react";

export const FileContextMenu = ({
  item,
  isTrashView = false,
  onPreview,
  onDownload,
  onRename,
  onMove,
  onToggleStar,
  onShare,
  onVersions,
  onActivity,
  onTrash,
  onRestore,
  onPermanentDelete,
}) => {
  const [open, setOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", handleOutside, true);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("pointerdown", handleOutside, true);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  const isFolder = item.resourceType === "folder";
  const perms = item.permissions || {};

  const runAction = (fn) => (e) => {
    e.stopPropagation();
    setOpen(false);
    fn?.(item);
  };

  return (
    <div
      ref={menuRef}
      className="relative inline-block text-left"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
        aria-label={`Actions for ${item.name}`}
      >
        <MoreVertical size={15} />
      </button>

      {open && (
        <div className="absolute right-0 mt-1.5 w-52 bg-white rounded-2xl shadow-xl border border-slate-100 py-1.5 z-50 text-xs animate-in fade-in zoom-in-95 duration-100">
          {isTrashView ? (
            <>
              {(perms.canRestore || item.isDeleted) && (
                <button
                  type="button"
                  onClick={runAction(onRestore)}
                  className="w-full px-3.5 py-2 text-left font-semibold text-emerald-700 hover:bg-emerald-50 flex items-center gap-2.5 cursor-pointer"
                >
                  <RotateCcw size={14} />
                  <span>Restore</span>
                </button>
              )}
              <button
                type="button"
                onClick={runAction(onPermanentDelete)}
                className="w-full px-3.5 py-2 text-left font-semibold text-rose-600 hover:bg-rose-50 flex items-center gap-2.5 cursor-pointer"
              >
                <Trash2 size={14} />
                <span>Delete Permanently</span>
              </button>
            </>
          ) : (
            <>
              {!isFolder && (
                <button
                  type="button"
                  onClick={runAction(onPreview)}
                  className="w-full px-3.5 py-2 text-left font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                >
                  <Eye size={14} className="text-slate-400" />
                  <span>Preview</span>
                </button>
              )}

              {!isFolder && perms.canDownload !== false && (
                <button
                  type="button"
                  onClick={runAction(onDownload)}
                  className="w-full px-3.5 py-2 text-left font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                >
                  <Download size={14} className="text-slate-400" />
                  <span>Download</span>
                </button>
              )}

              {item.source !== "task" && (
                <button
                  type="button"
                  onClick={runAction(onToggleStar)}
                  className="w-full px-3.5 py-2 text-left font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                >
                  <Star
                    size={14}
                    className={
                      item.isStarred
                        ? "text-amber-500 fill-amber-400"
                        : "text-slate-400"
                    }
                  />
                  <span>{item.isStarred ? "Remove Star" : "Add to Starred"}</span>
                </button>
              )}

              {item.source !== "task" && perms.canRename && (
                <button
                  type="button"
                  onClick={runAction(onRename)}
                  className="w-full px-3.5 py-2 text-left font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                >
                  <Edit3 size={14} className="text-slate-400" />
                  <span>Rename</span>
                </button>
              )}

              {item.source !== "task" && perms.canMove && (
                <button
                  type="button"
                  onClick={runAction(onMove)}
                  className="w-full px-3.5 py-2 text-left font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                >
                  <FolderInput size={14} className="text-slate-400" />
                  <span>Move to Folder</span>
                </button>
              )}

              {item.source !== "task" && (perms.canShare || perms.canManagePermissions) && (
                <button
                  type="button"
                  onClick={runAction(onShare)}
                  className="w-full px-3.5 py-2 text-left font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                >
                  <Share2 size={14} className="text-slate-400" />
                  <span>Share &amp; Permissions</span>
                </button>
              )}

              {!isFolder && item.source !== "task" && (
                <button
                  type="button"
                  onClick={runAction(onVersions)}
                  className="w-full px-3.5 py-2 text-left font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                >
                  <History size={14} className="text-slate-400" />
                  <span>Version History</span>
                </button>
              )}

              {item.source !== "task" && (
                <button
                  type="button"
                  onClick={runAction(onActivity)}
                  className="w-full px-3.5 py-2 text-left font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                >
                  <Activity size={14} className="text-slate-400" />
                  <span>Activity Log</span>
                </button>
              )}

              {item.source !== "task" && perms.canDelete && (
                <div className="border-t border-slate-100 mt-1 pt-1">
                  <button
                    type="button"
                    onClick={runAction(onTrash)}
                    className="w-full px-3.5 py-2 text-left font-semibold text-rose-600 hover:bg-rose-50 flex items-center gap-2.5 cursor-pointer"
                  >
                    <Trash2 size={14} />
                    <span>Move to Trash</span>
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};

export default FileContextMenu;
