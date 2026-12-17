import React from "react";
import { AlertTriangle, Copy, RefreshCw, SkipForward } from "lucide-react";
import { Modal } from "../../../shared/components/ui/Modal.jsx";
import { Button } from "../../../shared/components/ui/Button.jsx";

export const DuplicateFileModal = ({ prompt, onResolve }) => {
  if (!prompt) return null;

  return (
    <Modal
      isOpen={Boolean(prompt)}
      onClose={() => onResolve("cancel")}
      title="Duplicate File Detected"
      subtitle="One or more selected files already exist in this folder"
      icon={
        <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
          <AlertTriangle size={18} />
        </div>
      }
      maxWidth="max-w-md"
    >
      <div className="space-y-4">
        <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100 text-xs text-slate-600 space-y-1">
          <p className="font-semibold text-slate-800">
            Matching file{prompt.duplicates.length > 1 ? "s" : ""}:
          </p>
          <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-slate-600">
            {prompt.duplicates.slice(0, 5).map((name) => (
              <li key={name} className="truncate font-medium">
                {name}
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-2">
          <button
            type="button"
            onClick={() => onResolve("keep_both")}
            className="w-full p-3 rounded-lg border border-slate-200 hover:border-primary/40 hover:bg-indigo-50/40 flex items-start gap-3 text-left transition-all cursor-pointer"
          >
            <Copy size={16} className="text-primary mt-0.5 shrink-0" />
            <div>
              <p className="text-xs font-bold text-slate-800">Keep Both Files</p>
              <p className="text-[11px] text-slate-500">
                Automatically rename new upload (e.g. file (1).pdf)
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onResolve("replace")}
            className="w-full p-3 rounded-lg border border-slate-200 hover:border-primary/40 hover:bg-indigo-50/40 flex items-start gap-3 text-left transition-all cursor-pointer"
          >
            <RefreshCw size={16} className="text-emerald-600 mt-0.5 shrink-0" />
            <div>
              <p className="text-xs font-bold text-slate-800">
                Upload as New Version
              </p>
              <p className="text-[11px] text-slate-500">
                Preserve previous version in Version History and update file
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onResolve("skip")}
            className="w-full p-3 rounded-lg border border-slate-200 hover:border-slate-300 hover:bg-slate-50 flex items-start gap-3 text-left transition-all cursor-pointer"
          >
            <SkipForward size={16} className="text-slate-500 mt-0.5 shrink-0" />
            <div>
              <p className="text-xs font-bold text-slate-800">Skip Duplicates</p>
              <p className="text-[11px] text-slate-500">
                Upload only files that do not already exist here
              </p>
            </div>
          </button>
        </div>

        <div className="flex justify-end pt-2 border-t border-slate-100">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onResolve("cancel")}
          >
            Cancel
          </Button>
        </div>
      </div>
    </Modal>
  );
};

export default DuplicateFileModal;
