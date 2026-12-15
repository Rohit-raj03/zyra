import React, { useState, useRef, useEffect } from "react";
import {
  ChevronDown,
  ChevronRight,
  LogOut,
  MinusCircle,
  Moon,
  Settings,
  Shield,
  User,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { ROUTES } from "../../constants/routes.js";
import { Avatar } from "../ui/Avatar.jsx";
import { useUserPresence } from "../../utils/presence.js";

const ROLE_BADGE_STYLES = {
  admin: "bg-primary/12 text-primary",
  manager: "bg-primary/12 text-primary",
  member: "bg-slate-100 text-slate-600",
};

const PRESENCE_OPTIONS = [
  {
    id: "online",
    label: "Online",
    subtext: null,
    showChevron: false,
  },
  {
    id: "idle",
    label: "Idle",
    subtext: null,
    showChevron: true,
  },
  {
    id: "dnd",
    label: "Do Not Disturb",
    subtext: "You will not receive desktop notifications",
    showChevron: true,
  },
  {
    id: "invisible",
    label: "Invisible",
    subtext: "You will appear offline",
    showChevron: true,
  },
];

const PresenceIndicator = ({ status, compact = false }) => {
  if (status === "idle") {
    return (
      <Moon
        className={`${compact ? "w-3 h-3" : "w-3.5 h-3.5"} text-amber-500 fill-amber-500 shrink-0`}
        aria-hidden="true"
      />
    );
  }
  if (status === "dnd") {
    return (
      <MinusCircle
        className={`${compact ? "w-3 h-3" : "w-3.5 h-3.5"} text-rose-500 shrink-0`}
        aria-hidden="true"
      />
    );
  }
  if (status === "invisible") {
    return (
      <span
        className={`${compact ? "w-2.5 h-2.5" : "w-3 h-3"} rounded-full border-2 border-slate-400 bg-white shrink-0`}
        aria-hidden="true"
      />
    );
  }
  return (
    <span
      className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0"
      aria-hidden="true"
    />
  );
};

/**
 * Header user profile dropdown with interactive presence status submenu.
 */
export const ProfileDropdown = ({ user, onLogout, onOpen }) => {
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const [isStatusOpen, setIsStatusOpen] = useState(false);
  const [presence, setPresence] = useUserPresence();
  const menuRef = useRef(null);
  const closeTimeoutRef = useRef(null);

  useEffect(() => {
    if (!isOpen) {
      setIsStatusOpen(false);
      return;
    }

    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    document.addEventListener("pointerdown", handleClickOutside, true);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handleClickOutside, true);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (closeTimeoutRef.current) {
        window.clearTimeout(closeTimeoutRef.current);
      }
    };
  }, []);

  const currentPresence =
    PRESENCE_OPTIONS.find((opt) => opt.id === presence) || PRESENCE_OPTIONS[0];

  const openStatusSubmenu = () => {
    if (closeTimeoutRef.current) {
      window.clearTimeout(closeTimeoutRef.current);
      closeTimeoutRef.current = null;
    }
    setIsStatusOpen(true);
  };

  const scheduleCloseStatusSubmenu = () => {
    if (closeTimeoutRef.current) {
      window.clearTimeout(closeTimeoutRef.current);
    }
    closeTimeoutRef.current = window.setTimeout(() => {
      setIsStatusOpen(false);
    }, 120);
  };

  const handleToggleMenu = () => {
    setIsOpen((prev) => {
      const next = !prev;
      if (next) {
        onOpen?.();
      }
      return next;
    });
  };

  const handleSelectPresence = (nextId) => {
    setPresence(nextId);
    setIsStatusOpen(false);
  };

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={handleToggleMenu}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        className="group inline-flex items-center gap-2.5 px-2 py-1.5 border-0 bg-transparent hover:bg-slate-100/80 rounded-lg transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
      >
        <div className="relative w-8 h-8 shrink-0">
          <Avatar
            src={user?.avatar}
            name={user?.name}
            email={user?.email}
            size="sm"
            className="w-8 h-8 rounded-full object-cover"
          />
          <span
            className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-white rounded-full ring-2 ring-white flex items-center justify-center"
            aria-hidden="true"
          >
            <PresenceIndicator status={presence} compact />
          </span>
        </div>
        <div className="hidden sm:flex flex-col items-start text-left min-w-0">
          <span className="text-sm font-semibold text-slate-900 leading-tight whitespace-nowrap max-w-36 truncate">
            {user?.name || "Team Member"}
          </span>
          <span
            className={`mt-0.5 capitalize px-2 py-0.5 rounded-md text-[11px] font-semibold leading-none whitespace-nowrap ${
              ROLE_BADGE_STYLES[user?.role] || ROLE_BADGE_STYLES.member
            }`}
          >
            {user?.role || "member"}
          </span>
        </div>
        <ChevronDown
          className="w-4 h-4 text-slate-400 group-hover:text-primary transition-colors shrink-0"
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div
          role="menu"
          aria-label="User profile menu"
          className="absolute right-0 mt-2 w-60 bg-white rounded-2xl shadow-(--shadow-elevated) border border-slate-200/80 p-1.5 z-50"
        >
          {/* User Info Header */}
          <div className="px-3 py-2.5 border-b border-slate-100 flex items-center gap-3">
            <Avatar
              src={user?.avatar}
              name={user?.name}
              email={user?.email}
              size="md"
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-slate-900 truncate leading-tight">
                {user?.name || "Team Member"}
              </p>
              <p className="text-xs text-slate-500 truncate mt-0.5 leading-tight">
                {user?.email || ""}
              </p>
            </div>
          </div>

          {/* Interactive Presence Status Row + Submenu */}
          <div
            className="relative border-b border-slate-100 py-1"
            onMouseEnter={openStatusSubmenu}
            onMouseLeave={scheduleCloseStatusSubmenu}
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => setIsStatusOpen((prev) => !prev)}
              aria-haspopup="menu"
              aria-expanded={isStatusOpen}
              className="w-full px-3 py-2 rounded-lg flex items-center justify-between gap-2 text-left hover:bg-slate-50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <PresenceIndicator status={currentPresence.id} />
                <span className="text-sm font-medium text-slate-800 truncate">
                  {currentPresence.label}
                </span>
              </span>
              <ChevronRight
                className={`w-4 h-4 text-slate-400 shrink-0 transition-transform sm:transition-none ${
                  isStatusOpen ? "rotate-90 sm:rotate-0" : ""
                }`}
                aria-hidden="true"
              />
            </button>

            {isStatusOpen && (
              <div
                role="menu"
                aria-label="Select presence status"
                className="mt-1 mx-1 mb-1 sm:m-0 sm:absolute sm:right-full sm:top-0 sm:mr-2 bg-white border border-slate-200/80 shadow-(--shadow-elevated) rounded-2xl p-1.5 w-auto sm:w-64 z-50"
              >
                {PRESENCE_OPTIONS.map((option) => {
                  const isActive = option.id === currentPresence.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      role="menuitemradio"
                      aria-checked={isActive}
                      onClick={() => handleSelectPresence(option.id)}
                      className={`w-full px-3 py-2 rounded-lg flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30 ${
                        isActive
                          ? "bg-slate-100/90 font-semibold text-slate-900"
                          : "hover:bg-slate-50 text-slate-700 font-medium"
                      }`}
                    >
                      <span className="flex items-start gap-2.5 min-w-0">
                        <span className="mt-1 shrink-0 flex items-center justify-center w-3.5 h-3.5">
                          <PresenceIndicator status={option.id} />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm leading-snug">
                            {option.label}
                          </span>
                          {option.subtext && (
                            <span className="block text-[11px] font-normal text-slate-400 leading-tight mt-0.5">
                              {option.subtext}
                            </span>
                          )}
                        </span>
                      </span>
                      {option.showChevron && (
                        <ChevronRight
                          className="w-3.5 h-3.5 text-slate-400 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Primary Menu Items */}
          <div className="py-1">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setIsOpen(false);
                navigate(ROUTES.PROFILE);
              }}
              className="w-full text-left px-3 py-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
            >
              <User
                className="w-4 h-4 text-slate-500 shrink-0"
                aria-hidden="true"
              />
              <span>My Profile</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setIsOpen(false);
                navigate(ROUTES.SETTINGS);
              }}
              className="w-full text-left px-3 py-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
            >
              <Settings
                className="w-4 h-4 text-slate-500 shrink-0"
                aria-hidden="true"
              />
              <span>Settings</span>
            </button>
            {(user?.role === "admin" || user?.role === "manager") && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsOpen(false);
                  navigate(ROUTES.ADMIN);
                }}
                className="w-full text-left px-3 py-2 rounded-lg text-sm font-semibold text-slate-800 hover:bg-slate-50 flex items-center justify-between gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Shield
                    className="w-4 h-4 text-primary shrink-0"
                    aria-hidden="true"
                  />
                  <span className="truncate">
                    {user?.role === "admin"
                      ? "Admin Console"
                      : "Manager Console"}
                  </span>
                </span>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-primary/12 text-primary shrink-0">
                  {user?.role === "admin" ? "Root" : "Manager"}
                </span>
              </button>
            )}
          </div>

          {/* Sign Out */}
          <div className="border-t border-slate-100 pt-1">
            <button
              type="button"
              role="menuitem"
              onClick={async () => {
                setIsOpen(false);
                await onLogout?.();
                navigate(ROUTES.LOGIN, { replace: true });
              }}
              className="w-full text-left px-3 py-2 rounded-lg text-sm font-medium text-rose-600 hover:bg-rose-50/80 flex items-center gap-2.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
            >
              <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProfileDropdown;
