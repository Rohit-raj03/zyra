import React, { useState } from "react";
import { Hash, Loader2 } from "lucide-react";
import { Modal } from "../../../shared/components/ui/Modal.jsx";
import { MemberSearchPicker } from "./MemberSearchPicker.jsx";
import { channelService } from "../services/channel.service.js";
import { showToast } from "../../../shared/utils/toast.js";

export const NewChannelModal = ({ isOpen, onClose, onCreated }) => {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [selectedUsers, setSelectedUsers] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  if (!isOpen) return null;

  const reset = () => {
    setName("");
    setDescription("");
    setSelectedUsers([]);
    setError("");
  };

  const handleClose = () => {
    if (submitting) return;
    reset();
    onClose?.();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleaned = name.trim();
    if (cleaned.length < 2) {
      setError("Channel name must be at least 2 characters.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      const res = await channelService.createChannel({
        name: cleaned,
        description: description.trim(),
        memberIds: selectedUsers.map((u) => u.id),
      });
      showToast.success(`Channel #${res.channel.name} created.`);
      reset();
      onCreated?.(res.channel);
      onClose?.();
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || "Failed to create channel";
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      maxWidth="max-w-lg"
      title="New Channel"
      subtitle="Create a group channel and invite team members."
      icon={
        <div className="w-9 h-9 rounded-xl bg-indigo-50 text-primary flex items-center justify-center shrink-0">
          <Hash size={18} />
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">
            Channel Name *
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. frontend-squad"
            maxLength={60}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
            autoFocus
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">
            Description
          </label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What is this channel about?"
            maxLength={500}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary resize-none"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">
            Add Members (optional)
          </label>
          <MemberSearchPicker
            selectedUsers={selectedUsers}
            onChange={setSelectedUsers}
            placeholder="Search teammates to add..."
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={handleClose}
            disabled={submitting}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || name.trim().length < 2}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-primary text-white hover:opacity-95 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
          >
            {submitting && <Loader2 size={13} className="animate-spin" />}
            <span>Create Channel</span>
          </button>
        </div>
      </form>
    </Modal>
  );
};

export default NewChannelModal;
