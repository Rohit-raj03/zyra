import React, { useState, useEffect, useRef } from "react";
import { History, Upload, RotateCcw, Loader2, CheckCircle2 } from "lucide-react";
import { Modal } from "../../../shared/components/ui/Modal.jsx";
import { Button } from "../../../shared/components/ui/Button.jsx";
import { Avatar } from "../../../shared/components/ui/Avatar.jsx";
import { fileService } from "../services/file.service.js";
import { FILE_ACCEPT_STRING } from "../utils/fileHelpers.js";
import { formatDate } from "../../../shared/utils/formatDate.js";
import { showToast } from "../../../shared/utils/toast.js";

export const FileVersionsModal = ({ file, onClose, onVersionUpdated }) => {
  const fileInputRef = useRef(null);
  const [versions, setVersions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [restoringId, setRestoringId] = useState(null);
  const [changeNote, setChangeNote] = useState("");

  const fileId = file?.id || file?._id;
  const canEdit = Boolean(file?.permissions?.canEdit);
  const canRestore = Boolean(file?.permissions?.canRestore || file?.permissions?.canEdit);

  const loadVersions = async () => {
    if (!fileId) return;
    setLoading(true);
    try {
      const res = await fileService.getFileVersions(fileId);
      setVersions(Array.isArray(res?.versions) ? res.versions : []);
    } catch (err) {
      showToast.error(err, "Could not load version history");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadVersions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileId]);

  if (!file) return null;

  const handleUploadNewVersion = async (selectedFile) => {
    if (!selectedFile) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("files", selectedFile);
      if (changeNote.trim()) {
        fd.append("changeNote", changeNote.trim());
      }
      await fileService.uploadFileVersion(fileId, fd);
      showToast.success("New file version uploaded!");
      setChangeNote("");
      await loadVersions();
      onVersionUpdated?.();
    } catch (err) {
      showToast.error(err, "Failed to upload new version");
    } finally {
      setUploading(false);
    }
  };

  const handleRestore = async (ver) => {
    setRestoringId(ver.id);
    try {
      await fileService.restoreFileVersion(fileId, ver.id);
      showToast.success(`Restored version v${ver.versionNumber}`);
      await loadVersions();
      onVersionUpdated?.();
    } catch (err) {
      showToast.error(err, "Failed to restore version");
    } finally {
      setRestoringId(null);
    }
  };

  return (
    <Modal
      isOpen={Boolean(file)}
      onClose={onClose}
      title="Version History"
      subtitle={file.name}
      icon={
        <div className="w-9 h-9 rounded-xl bg-indigo-50 text-primary flex items-center justify-center">
          <History size={18} />
        </div>
      }
      maxWidth="max-w-xl"
    >
      <div className="space-y-4 text-xs">
        <input
          type="file"
          ref={fileInputRef}
          accept={FILE_ACCEPT_STRING}
          onChange={(e) => {
            if (e.target.files?.[0]) {
              handleUploadNewVersion(e.target.files[0]);
              e.target.value = "";
            }
          }}
          className="hidden"
        />

        {canEdit && (
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2.5">
            <p className="font-bold text-slate-800">Upload New Version</p>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={changeNote}
                onChange={(e) => setChangeNote(e.target.value)}
                placeholder="Optional change note (e.g. Updated Q4 metrics)"
                className="flex-1 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-800"
              />
              <Button
                type="button"
                size="sm"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
              >
                {uploading ? (
                  <Loader2 size={14} className="animate-spin mr-1.5" />
                ) : (
                  <Upload size={14} className="mr-1.5" />
                )}
                <span>{uploading ? "Uploading..." : "Upload Version"}</span>
              </Button>
            </div>
          </div>
        )}

        {loading ? (
          <div className="py-10 flex flex-col items-center gap-2 text-slate-400">
            <Loader2 size={24} className="animate-spin text-primary" />
            <span>Loading versions...</span>
          </div>
        ) : versions.length === 0 ? (
          <p className="py-8 text-center text-slate-400">No version history available.</p>
        ) : (
          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {versions.map((ver) => (
              <div
                key={ver.id}
                className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 ${
                  ver.isCurrent
                    ? "bg-indigo-50/40 border-indigo-200"
                    : "bg-white border-slate-200"
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold shrink-0 ${
                      ver.isCurrent
                        ? "bg-primary text-white"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    v{ver.versionNumber}
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-slate-900 truncate">
                        {ver.name}
                      </span>
                      {ver.isCurrent && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                          <CheckCircle2 size={10} />
                          Current
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-600">{ver.changeNote}</p>
                    <div className="flex items-center gap-2 text-[10px] text-slate-400">
                      <Avatar
                        src={ver.uploadedBy?.avatar}
                        name={ver.uploadedBy?.name}
                        size="xxs"
                      />
                      <span>{ver.uploadedBy?.name || "Member"}</span>
                      <span>•</span>
                      <span>{ver.size}</span>
                      <span>•</span>
                      <span>{formatDate(ver.createdAt)}</span>
                    </div>
                  </div>
                </div>

                {!ver.isCurrent && canRestore && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={restoringId === ver.id}
                    onClick={() => handleRestore(ver)}
                    className="shrink-0"
                  >
                    {restoringId === ver.id ? (
                      <Loader2 size={13} className="animate-spin mr-1" />
                    ) : (
                      <RotateCcw size={13} className="mr-1" />
                    )}
                    Restore
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
};

export default FileVersionsModal;
