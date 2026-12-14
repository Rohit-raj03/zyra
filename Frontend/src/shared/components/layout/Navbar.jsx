import React, { useState, useRef, useEffect } from "react";
import { Search, Menu, FolderKanban, CheckSquare, Loader2 } from "lucide-react";
import { useAuth } from "../../../features/auth/hooks/useAuth.js";
import { NotificationDropdown } from "../../../features/notifications/components/NotificationDropdown.jsx";
import { ProfileDropdown } from "./ProfileDropdown.jsx";
import { dashboardService } from "../../../features/dashboard/services/dashboard.service.js";
import { useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import { ROUTES } from "../../constants/routes.js";
import { BRAND } from "../../constants/branding.js";
import { Avatar } from "../ui/Avatar.jsx";
import { ThinScrollbar } from "../ui/ThinScrollbar.jsx";
import { openTaskOverview } from "../../../features/tasks/store/taskSlice.js";
import { isAbortError } from "../../../features/dashboard/utils/requestCache.js";

/**
 * Shared Layout Component: Navbar
 * Layer: shared/components/layout/
 * Responsibility: Top navigation header with scoped global search bar, hamburger toggle,
 * interactive notification bell + logs dropdown, and profile dropdown.
 */
export const Navbar = ({ onToggleSidebar }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const [search, setSearch] = useState("");
  const [searchResults, setSearchResults] = useState({
    projects: [],
    tasks: [],
    users: [],
  });
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isSearching, setIsSearching] = useState(false);

  const searchContainerRef = useRef(null);

  // Scoped Global Search (only returns projects/tasks/records authorized for current user)
  useEffect(() => {
    const trimmed = search.trim();
    if (!trimmed) {
      setSearchResults({ projects: [], tasks: [], users: [] });
      setIsSearchOpen(false);
      setIsSearching(false);
      return;
    }

    let cancelled = false;
    const controller = new AbortController();
    setIsSearching(true);
    setIsSearchOpen(true);

    const timer = setTimeout(async () => {
      try {
        const res = await dashboardService.searchWorkspace(
          trimmed,
          "accessible",
          { signal: controller.signal },
        );
        if (!cancelled && !controller.signal.aborted) {
          setSearchResults({
            projects: Array.isArray(res?.projects) ? res.projects : [],
            tasks: Array.isArray(res?.tasks) ? res.tasks : [],
            users: Array.isArray(res?.users) ? res.users : [],
          });
        }
      } catch (err) {
        if (!cancelled && !isAbortError(err, controller.signal)) {
          setSearchResults({ projects: [], tasks: [], users: [] });
        }
      } finally {
        if (!cancelled && !controller.signal.aborted) {
          setIsSearching(false);
        }
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, [search]);

  useEffect(() => {
    if (!isSearchOpen) return;

    const handleOutsideSearch = (event) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target)
      ) {
        setIsSearchOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setIsSearchOpen(false);
      }
    };

    document.addEventListener("pointerdown", handleOutsideSearch, true);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handleOutsideSearch, true);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isSearchOpen]);

  const hasAnyResult =
    searchResults.projects.length > 0 ||
    searchResults.tasks.length > 0 ||
    searchResults.users.length > 0;

  return (
    <header className="h-20 bg-white px-4 md:px-5 flex items-center justify-between sticky top-0 z-30 border-b border-slate-100">
      {/* Left: Mobile hamburger menu & logo */}
      <div className="flex items-center gap-2 sm:gap-3 lg:hidden shrink-0">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="w-9 h-9 min-w-9 min-h-9 rounded-lg border-0 bg-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 flex items-center justify-center shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
          title="Toggle Navigation Menu"
          aria-label="Toggle navigation menu"
        >
          <Menu size={20} strokeWidth={2.2} aria-hidden="true" />
        </button>

        <img
          src={BRAND.PRODUCT_LOGO_PATH}
          alt={BRAND.PRODUCT_NAME}
          className="w-11 h-11 min-w-11 min-h-11 object-contain shrink-0 drop-shadow-sm cursor-pointer transition-transform hover:scale-105"
          onClick={() => navigate(ROUTES.DASHBOARD)}
        />
        <span className="font-bold text-slate-900 text-lg tracking-tight hidden sm:inline-block">
          {BRAND.PRODUCT_NAME}
        </span>
      </div>

      {/* Center: Scoped Global Search */}
      <div className="flex-1 max-w-md mx-2 sm:mx-4" ref={searchContainerRef}>
        <div className="relative">
          <input
            type="text"
            placeholder="Search your projects, tasks, or team..."
            value={search}
            onFocus={() => search.trim() && setIsSearchOpen(true)}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full h-10 pl-5 pr-11 bg-surface-input hover:bg-surface-subtle text-xs font-medium text-slate-800 rounded-full border border-transparent focus-visible:border-primary/30 focus-visible:bg-white focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30 transition-all placeholder:text-slate-400"
          />
          <button
            type="button"
            aria-label="Search"
            onClick={() => search.trim() && setIsSearchOpen(true)}
            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-primary transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30 rounded-lg"
          >
            {isSearching ? (
              <Loader2
                size={16}
                className="animate-spin text-primary"
                aria-hidden="true"
              />
            ) : (
              <Search size={18} aria-hidden="true" />
            )}
          </button>

          {isSearchOpen && search.trim() && (
            <div className="absolute left-0 right-0 mt-2 bg-white rounded-2xl shadow-(--shadow-elevated) border border-slate-200/80 p-1.5 z-50">
              {isSearching && !hasAnyResult ? (
                <div className="px-4 py-6 text-center text-xs text-slate-400">
                  Searching your authorized workspace...
                </div>
              ) : !hasAnyResult ? (
                <div className="px-4 py-6 text-center text-xs text-slate-400">
                  No matching projects, tasks, or colleagues found in your
                  workspace.
                </div>
              ) : (
                <ThinScrollbar className="max-h-96 divide-y divide-slate-100">
                  {searchResults.projects.length > 0 && (
                    <div className="py-1">
                      <p className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Projects
                      </p>
                      {searchResults.projects.map((p) => (
                        <button
                          key={p.id || p._id}
                          type="button"
                          onClick={() => {
                            setIsSearchOpen(false);
                            setSearch("");
                            navigate(ROUTES.PROJECT_DETAILS(p.id || p._id));
                          }}
                          className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50 flex items-center gap-2.5 text-xs cursor-pointer focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
                        >
                          <FolderKanban
                            size={14}
                            className="text-primary shrink-0"
                            aria-hidden="true"
                          />
                          <span className="font-semibold text-slate-800 truncate">
                            {p.name}
                          </span>
                          <span className="ml-auto text-[10px] text-slate-400 shrink-0">
                            {p.status}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.tasks.length > 0 && (
                    <div className="py-1">
                      <p className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Tasks
                      </p>
                      {searchResults.tasks.map((t) => (
                        <button
                          key={t.id || t._id}
                          type="button"
                          onClick={() => {
                            setIsSearchOpen(false);
                            setSearch("");
                            dispatch(openTaskOverview(t.id || t._id));
                          }}
                          className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50 flex items-center gap-2.5 text-xs cursor-pointer focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
                        >
                          <CheckSquare
                            size={14}
                            className="text-emerald-600 shrink-0"
                            aria-hidden="true"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-slate-800 truncate">
                              {t.title}
                            </p>
                            <p className="text-[10px] text-slate-400 truncate">
                              {t.projectName}
                            </p>
                          </div>
                          <span className="text-[10px] text-slate-400 shrink-0">
                            {t.status}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.users.length > 0 && (
                    <div className="py-1">
                      <p className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Team
                      </p>
                      {searchResults.users.map((u) => (
                        <button
                          key={u.id || u._id}
                          type="button"
                          onClick={() => {
                            setIsSearchOpen(false);
                            setSearch("");
                            navigate(ROUTES.TEAM);
                          }}
                          className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50 flex items-center gap-2.5 text-xs cursor-pointer focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
                        >
                          <Avatar src={u.avatar} name={u.name} size="xs" />
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-slate-800 truncate">
                              {u.name}
                            </p>
                            <p className="text-[10px] text-slate-400 truncate">
                              {u.jobTitle || u.department || u.email}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </ThinScrollbar>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Right: Notifications & User Profile */}
      <div className="flex items-center gap-2.5 sm:gap-3.5">
        <NotificationDropdown />
        <ProfileDropdown user={user} onLogout={logout} />
      </div>
    </header>
  );
};

export default Navbar;
