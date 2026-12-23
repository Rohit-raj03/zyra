import React, { useState, useEffect, useRef } from "react";
import { Search, X, Loader2, UserPlus } from "lucide-react";
import { Avatar } from "../../../shared/components/ui/Avatar.jsx";
import { channelService } from "../services/channel.service.js";

/**
 * Reusable debounced user search picker with chip selection.
 * Used in both NewChannelModal and ChannelInfoDrawer ("Add Members").
 */
export const MemberSearchPicker = ({
  channelId = null,
  selectedUsers = [],
  onChange,
  placeholder = "Search users by name or email...",
}) => {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  useEffect(() => {
    if (!isOpen && !query.trim()) return;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await channelService.searchUsers(query.trim(), channelId);
        const selectedIds = new Set(selectedUsers.map((u) => String(u.id)));
        setResults((res?.users || []).filter((u) => !selectedIds.has(String(u.id))));
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [query, channelId, isOpen, selectedUsers]);

  const handleSelect = (user) => {
    if (selectedUsers.some((u) => String(u.id) === String(user.id))) return;
    onChange([...selectedUsers, user]);
    setResults((prev) => prev.filter((u) => String(u.id) !== String(user.id)));
    setQuery("");
  };

  const handleRemove = (userId) => {
    onChange(selectedUsers.filter((u) => String(u.id) !== String(userId)));
  };

  return (
    <div ref={containerRef} className="space-y-2.5">
      {/* Selected user chips */}
      {selectedUsers.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selectedUsers.map((user) => (
            <span
              key={user.id}
              className="inline-flex items-center gap-1.5 pl-1 pr-2 py-1 rounded-full bg-indigo-50 border border-indigo-100 text-xs font-medium text-slate-800"
            >
              <Avatar src={user.avatar} name={user.name} size="xs" />
              <span className="max-w-32 truncate">{user.name}</span>
              <button
                type="button"
                onClick={() => handleRemove(user.id)}
                className="text-slate-400 hover:text-rose-500 transition-colors cursor-pointer"
                aria-label={`Remove ${user.name}`}
              >
                <X size={12} />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Search input */}
      <div className="relative">
        <Search
          size={14}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
        />
        <input
          type="text"
          value={query}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
          }}
          placeholder={placeholder}
          className="w-full pl-9 pr-8 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
        />
        {loading && (
          <Loader2
            size={14}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 animate-spin"
          />
        )}

        {isOpen && (
          <div className="absolute z-30 mt-1.5 w-full bg-white rounded-xl border border-slate-200 shadow-lg max-h-56 overflow-y-auto divide-y divide-slate-100">
            {loading && results.length === 0 ? (
              <div className="p-3 text-center text-xs text-slate-400">
                Searching users...
              </div>
            ) : results.length > 0 ? (
              results.map((user) => (
                <button
                  key={user.id}
                  type="button"
                  onClick={() => handleSelect(user)}
                  className="w-full flex items-center justify-between gap-2.5 px-3 py-2 text-left hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar src={user.avatar} name={user.name} size="sm" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-800 truncate">
                        {user.name}
                      </p>
                      <p className="text-[11px] text-slate-400 truncate">
                        {user.email}
                      </p>
                    </div>
                  </div>
                  <UserPlus size={14} className="text-primary shrink-0" />
                </button>
              ))
            ) : (
              <div className="p-3 text-center text-xs text-slate-400">
                {query.trim() ? "No matching users found." : "Type a name or email to search."}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default MemberSearchPicker;
