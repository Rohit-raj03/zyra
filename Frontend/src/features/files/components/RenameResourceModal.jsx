import React, { useState, useEffect } from "react";
import { Edit3 } from "lucide-react";
import { Modal } from "../../../shared/components/ui/Modal.jsx";
import { Button } from "../../../shared/components/ui/Button.jsx";

export const RenameResourceModal = ({
  resource,
  onClose,
  onSubmit,
  isSubmitting = false,
}) => {
  const [name, setName] = useState("");

  useEffect(() => {
    if (resource) {
      setName(resource.name || "");
    }
  }, [resource]);

  if (!resource) return null;

  const isFolder = resource.resourceType === "folder";

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || trimmed === resource.name || isSubmitting) return;
    await onSubmit(resource, trimmed);
  };

  return (
    <Modal
      isOpen={Boolean(resource)}
      onClose={onClose}
      title={`Rename ${isFolder ? "Folder" : "File"}`}
      icon={
        <div className="w-9 h-9 rounded-xl bg-indigo-50 text-primary flex items-center justify-center">
          <Edit3 size={17} />
        </div>
      }
      maxWidth="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="rename-resource-input"
            className="block text-xs font-bold uppercase tracking-wider text-slate-700"
          >
            New Name
          </label>
          <input
            id="rename-resource-input"
            type="text"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            disabled={!name.trim() || name.trim() === resource.name || isSubmitting}
          >
            {isSubmitting ? "Saving..." : "Save Name"}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export default RenameResourceModal;
