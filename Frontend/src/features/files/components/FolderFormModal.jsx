import React, { useState, useEffect } from "react";
import { FolderPlus } from "lucide-react";
import { Modal } from "../../../shared/components/ui/Modal.jsx";
import { Button } from "../../../shared/components/ui/Button.jsx";

const FOLDER_COLORS = [
  "#4361EE",
  "#10B981",
  "#F59E0B",
  "#EF4444",
  "#7064F6",
  "#0284C7",
];

export const FolderFormModal = ({
  isOpen,
  onClose,
  onSubmit,
  parentFolderName = "",
  projectName = "",
  isSubmitting = false,
}) => {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState("#4361EE");

  useEffect(() => {
    if (isOpen) {
      setName("");
      setDescription("");
      setColor("#4361EE");
    }
  }, [isOpen]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim() || isSubmitting) return;
    await onSubmit({ name: name.trim(), description: description.trim(), color });
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Create New Folder"
      subtitle={
        parentFolderName
          ? `Inside "${parentFolderName}"`
          : projectName
          ? `In project "${projectName}"`
          : "In My Files"
      }
      icon={
        <div className="w-9 h-9 rounded-xl bg-indigo-50 text-primary flex items-center justify-center">
          <FolderPlus size={18} />
        </div>
      }
      maxWidth="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="drive-folder-name"
            className="block text-xs font-bold uppercase tracking-wider text-slate-700"
          >
            Folder Name <span className="text-rose-500">*</span>
          </label>
          <input
            id="drive-folder-name"
            type="text"
            autoFocus
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Design Documents"
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="drive-folder-desc"
            className="block text-xs font-bold uppercase tracking-wider text-slate-700"
          >
            Description <span className="text-slate-400 font-normal">(Optional)</span>
          </label>
          <input
            id="drive-folder-desc"
            type="text"
            maxLength={300}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Brief note about what belongs in this folder"
            className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-bold uppercase tracking-wider text-slate-700">
            Folder Accent
          </span>
          <div className="flex items-center gap-2">
            {FOLDER_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                className={`w-7 h-7 rounded-full transition-transform cursor-pointer ${
                  color === c ? "ring-2 ring-offset-2 ring-slate-900 scale-110" : ""
                }`}
                style={{ backgroundColor: c }}
                aria-label={`Select color ${c}`}
              />
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            disabled={!name.trim() || isSubmitting}
          >
            {isSubmitting ? "Creating..." : "Create Folder"}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export default FolderFormModal;
