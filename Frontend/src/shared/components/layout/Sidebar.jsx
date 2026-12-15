import React, { useState, useEffect, useCallback } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
  LayoutGrid,
  Calendar,
  BookOpen,
  FolderKanban,
  Settings,
  Send,
  FolderPlus,
  PanelLeftClose,
  PanelLeft,
  X,
} from "lucide-react";

import { ROUTES } from "../../constants/routes.js";
import { BRAND } from "../../constants/branding.js";
import { storage } from "../../utils/localStorage.js";

/**
 * Shared Layout Component: Sidebar
 * Layer: shared/components/layout/
 * Governed by Master Design System (design.md):
 * - Smooth left-to-right expand & right-to-left collapse using cubic-bezier(0.22, 1, 0.36, 1)
 * - Centered collapsed icon buttons (w-10 justify-center mx-auto px-0)
 * - Fixed non-shrinking mobile drawer header controls (min-w-9 min-h-9 shrink-0) & 44px logo
 */
export const Sidebar = ({ isOpen, onClose }) => {
  const navigate = useNavigate();

  const [isCollapsed, setIsCollapsed] = useState(() =>
    Boolean(storage.get("agentrazira_sidebar_collapsed", false)),
  );

  const [activeTooltip, setActiveTooltip] = useState(null);

  // Mobile drawer smooth exit animation state
  const [shouldRenderMobile, setShouldRenderMobile] = useState(isOpen);
  const [isMobileAnimatingIn, setIsMobileAnimatingIn] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setShouldRenderMobile(true);
      const raf = requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setIsMobileAnimatingIn(true);
        });
      });
      return () => cancelAnimationFrame(raf);
    } else {
      setIsMobileAnimatingIn(false);
      const timer = setTimeout(() => {
        setShouldRenderMobile(false);
      }, 280);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  const handleCloseDrawer = useCallback(() => {
    setIsMobileAnimatingIn(false);
    setTimeout(() => {
      onClose?.();
    }, 240);
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === "Escape") handleCloseDrawer();
    };

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, handleCloseDrawer]);

  const handleToggleCollapse = () => {
    setActiveTooltip(null);
    setIsCollapsed((prev) => {
      const next = !prev;
      storage.set("agentrazira_sidebar_collapsed", next);
      return next;
    });
  };

  const primaryNavItems = [
    { label: "Dashboard", icon: LayoutGrid, to: ROUTES.DASHBOARD },
    { label: "Schedule", icon: Calendar, to: ROUTES.TIMELINE },
    { label: "Tasks", icon: BookOpen, to: ROUTES.TASKS },
    { label: "Projects", icon: FolderKanban, to: ROUTES.PROJECTS },
    {
      label: "Messages",
      icon: Send,
      to: ROUTES.MESSAGES,
      disabled: true,
      badge: "Soon",
    },
    { label: "Files", icon: FolderPlus, to: ROUTES.FILES },
  ];

  const settingsNavItem = {
    label: "Settings",
    icon: Settings,
    to: ROUTES.SETTINGS,
  };

  // Shared Button component properties (design.md Blueprint 4)
  const sharedButtonBase =
    "select-none tracking-[-0.01em] transition-all duration-200 ease-out cursor-pointer focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30 active:scale-[0.985]";

  // Smooth spring-like cubic-bezier for left-to-right & right-to-left motion
  const slideEasing = "ease-[cubic-bezier(0.22,1,0.36,1)]";

  const getNavItemClasses = ({ isActive }) =>
    [
      "group relative flex items-center h-10 rounded-lg text-sm overflow-hidden",
      sharedButtonBase,
      isCollapsed ? "w-10 justify-center mx-auto px-0" : "w-full px-2.5",
      isActive
        ? "t-surface-primary text-white font-semibold"
        : "border border-transparent bg-transparent text-slate-600 font-medium hover:bg-slate-100/80 hover:text-slate-900",
    ].join(" ");

  return (
    <>
      {/* ======================================================== */}
      {/* 1. MOBILE & TABLET DRAWER OVERLAY (< 1024px only)        */}
      {/* ======================================================== */}
      {shouldRenderMobile && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Workspace navigation"
        >
          {/* Backdrop with smooth fade */}
          <div
            onClick={handleCloseDrawer}
            className={`fixed inset-0 bg-slate-900/40 backdrop-blur-xs transition-opacity duration-300 ${slideEasing} ${
              isMobileAnimatingIn ? "opacity-100" : "opacity-0"
            }`}
            aria-hidden="true"
          />

          {/* Drawer Panel: Left-to-Right on Open, Right-to-Left on Close */}
          <aside
            className={`relative z-10 w-60 h-full bg-surface-card flex flex-col shadow-(--shadow-elevated) border-r border-border-default rounded-none transform transition-transform duration-300 ${slideEasing} will-change-transform ${
              isMobileAnimatingIn ? "translate-x-0" : "-translate-x-full"
            }`}
          >
            {/* Drawer Header */}
            <div className="h-20 px-4 flex items-center justify-between gap-2 shrink-0 border-b border-slate-100">
              {/* Brand Cluster: Logo (clickable w/ hover) + Title/Subtitle as plain text */}
              <div className="flex items-center min-w-0 group">
                <button
                  type="button"
                  onClick={() => {
                    navigate(ROUTES.DASHBOARD);
                    handleCloseDrawer();
                  }}
                  className="p-1 rounded-lg shrink-0 cursor-pointer transition-transform duration-200 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                  title={BRAND.PRODUCT_NAME}
                  aria-label={BRAND.PRODUCT_NAME}
                >
                  <img
                    src={BRAND.PRODUCT_LOGO_PATH}
                    alt={BRAND.PRODUCT_NAME}
                    className="w-10 h-10 sm:w-11 sm:h-11 min-w-10 min-h-10 object-contain shrink-0 drop-shadow-xs transition-transform hover:scale-105"
                  />
                </button>

                {/* Brand Text: Plain text (not a button), always visible in drawer */}
                <div className="overflow-hidden transition-all duration-300 max-w-40 opacity-100 translate-x-0 ml-2.5">
                  <span className="block font-bold text-slate-900 text-[17px] tracking-tight leading-none">
                    {BRAND.PRODUCT_NAME}
                  </span>
                  <span className="block text-[10px] font-medium text-slate-500 whitespace-nowrap leading-tight mt-1 truncate">
                    {BRAND.PRODUCT_SHORT_ATTRIBUTION}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCloseDrawer}
                className={`w-9 h-9 min-w-9 min-h-9 p-0 rounded-lg border border-transparent bg-transparent text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 flex items-center justify-center shrink-0 ${sharedButtonBase}`}
                aria-label="Close navigation menu"
              >
                <X size={18} strokeWidth={2.1} />
              </button>
            </div>

            {/* Drawer Nav Items */}
            <nav className="thin-scrollbar flex-1 flex flex-col gap-1.5 px-3 py-4 overflow-y-auto">
              {primaryNavItems.map((item) => {
                const Icon = item.icon;

                if (item.disabled) {
                  return (
                    <div
                      key={item.label}
                      className="flex items-center justify-between px-3 h-10 rounded-lg text-slate-400 bg-surface-input/70 opacity-55 cursor-not-allowed select-none text-sm border border-slate-100"
                      aria-disabled="true"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Icon
                          size={18}
                          strokeWidth={2}
                          className="text-slate-400 shrink-0"
                        />
                        <span className="truncate font-medium text-slate-400">
                          {item.label}
                        </span>
                      </div>
                      <span className="text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-md bg-surface-subtle text-slate-500 border border-border-default leading-none shrink-0">
                        {item.badge || "Soon"}
                      </span>
                    </div>
                  );
                }

                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={handleCloseDrawer}
                    className={({ isActive }) =>
                      `group flex items-center gap-2.5 px-3 h-10 rounded-lg text-sm ${sharedButtonBase} ${
                        isActive
                          ? "t-surface-primary text-white font-semibold"
                          : "border border-transparent bg-transparent text-slate-600 font-medium hover:bg-slate-100/80 hover:text-slate-900"
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Icon
                          size={18}
                          strokeWidth={2.1}
                          className={`shrink-0 transition-colors ${
                            isActive
                              ? "text-white opacity-95"
                              : "text-slate-400 group-hover:text-slate-700"
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </>
                    )}
                  </NavLink>
                );
              })}
            </nav>

            {/* Drawer Settings Footer */}
            <div className="p-3 pb-4 border-t border-slate-100 shrink-0">
              <NavLink
                to={settingsNavItem.to}
                onClick={handleCloseDrawer}
                className={({ isActive }) =>
                  `group flex items-center gap-2.5 px-3 h-10 rounded-lg text-sm ${sharedButtonBase} ${
                    isActive
                      ? "t-surface-primary text-white font-semibold"
                      : "border border-transparent bg-transparent text-slate-600 font-medium hover:bg-slate-100/80 hover:text-slate-900"
                  }`
                }
              >
                {({ isActive }) => {
                  const SettingsIcon = settingsNavItem.icon;
                  return (
                    <>
                      <SettingsIcon
                        size={18}
                        strokeWidth={2.1}
                        className={`shrink-0 transition-colors ${
                          isActive
                            ? "text-white opacity-95"
                            : "text-slate-400 group-hover:text-slate-700"
                        }`}
                      />
                      <span className="truncate">{settingsNavItem.label}</span>
                    </>
                  );
                }}
              </NavLink>
            </div>
          </aside>
        </div>
      )}

      {/* ======================================================== */}
      {/* 2. DESKTOP PERMANENT SIDEBAR (>= 1024px In-Flow only)    */}
      {/* ======================================================== */}
      <aside
        onMouseLeave={() => setActiveTooltip(null)}
        className={`hidden lg:flex flex-col shrink-0 h-screen sticky top-0 bg-surface-card border-r border-border-default rounded-none z-40 overflow-visible transition-[width] duration-300 ${slideEasing} will-change-[width] ${
          isCollapsed ? "w-17" : "w-60"
        }`}
      >
        {/* Top Header / Branding Section */}
        <div
          className={`relative h-20 flex items-center shrink-0 border-b border-slate-100 ${
            isCollapsed ? "justify-center px-2" : "justify-between px-3.5"
          }`}
        >
          {/* Brand Cluster: Logo (clickable w/ hover) + Title/Subtitle as plain text */}
          <div className="flex items-center min-w-0 group">
            <button
              type="button"
              onClick={() => navigate(ROUTES.DASHBOARD)}
              className={`p-1 rounded-lg shrink-0 cursor-pointer transition-transform duration-200 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 ${
                isCollapsed ? "p-0.5" : ""
              }`}
              title={BRAND.PRODUCT_NAME}
              aria-label={BRAND.PRODUCT_NAME}
            >
              <img
                src={BRAND.PRODUCT_LOGO_PATH}
                alt={BRAND.PRODUCT_NAME}
                className="w-11 h-11 min-w-11 min-h-11 object-contain shrink-0 drop-shadow-xs transition-transform duration-200 hover:scale-105"
              />
            </button>

            {/* Brand Text: Plain text (not a button), hides smoothly on collapse */}
            <div
              className={`overflow-hidden transition-all duration-300 ${slideEasing} ${
                isCollapsed
                  ? "max-w-0 opacity-0 -translate-x-2 ml-0 pointer-events-none"
                  : "max-w-40 opacity-100 translate-x-0 ml-2.5"
              }`}
            >
              <span className="block font-bold text-slate-900 text-lg tracking-tight truncate leading-tight">
                {BRAND.PRODUCT_NAME}
              </span>
              <span className="block text-[11px] font-medium text-slate-500 whitespace-nowrap leading-tight mt-0.5 truncate">
                {BRAND.PRODUCT_SHORT_ATTRIBUTION}
              </span>
            </div>
          </div>

          {/* Collapse / Expand Toggle Button */}
          <button
            type="button"
            onClick={handleToggleCollapse}
            className={[
              "rounded-full flex items-center justify-center shrink-0",
              "text-slate-500 hover:bg-slate-200/70 hover:text-slate-800",
              "active:scale-95 transition-all duration-200 cursor-pointer",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300",
              isCollapsed
                ? "w-6 h-6 absolute right-0 translate-x-1/2 top-1/2 -translate-y-1/2 z-40 bg-white border border-slate-200 shadow-xs"
                : "w-8 h-8 bg-transparent",
            ]
              .filter(Boolean)
              .join(" ")}
            title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!isCollapsed}
          >
            {isCollapsed ? (
              <PanelLeft size={13} strokeWidth={2} className="w-3.5 h-3.5" />
            ) : (
              <PanelLeftClose
                size={15}
                strokeWidth={1.9}
                className="w-3.75 h-3.75"
              />
            )}
          </button>
        </div>

        {/* Primary Navigation Items */}
        <nav
          className={`flex-1 flex flex-col gap-1.5 px-3 py-4 ${
            isCollapsed ? "overflow-visible" : "thin-scrollbar overflow-y-auto"
          }`}
        >
          {primaryNavItems.map((item) => {
            const Icon = item.icon;

            if (item.disabled) {
              return (
                <div
                  key={item.label}
                  onMouseEnter={() =>
                    isCollapsed && setActiveTooltip(item.label)
                  }
                  onFocus={() => isCollapsed && setActiveTooltip(item.label)}
                  onBlur={() => setActiveTooltip(null)}
                  aria-disabled="true"
                  className={`group relative flex items-center h-10 rounded-lg border border-transparent opacity-55 cursor-not-allowed select-none transition-all duration-200 ${
                    isCollapsed
                      ? "w-10 justify-center mx-auto px-0"
                      : "w-full px-2.5"
                  }`}
                >
                  <Icon
                    size={18}
                    strokeWidth={2}
                    className="shrink-0 text-slate-400"
                  />

                  <div
                    className={`flex items-center flex-1 min-w-0 overflow-hidden transition-all duration-300 ${slideEasing} ${
                      isCollapsed
                        ? "max-w-0 opacity-0 -translate-x-2 ml-0"
                        : "max-w-44 opacity-100 translate-x-0 ml-2.5"
                    }`}
                  >
                    <span className="text-sm truncate font-medium text-slate-400">
                      {item.label}
                    </span>
                    <span className="ml-auto text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-md bg-surface-subtle text-slate-500 border border-border-default leading-none shrink-0">
                      {item.badge || "Soon"}
                    </span>
                  </div>

                  {isCollapsed && activeTooltip === item.label && (
                    <span
                      role="tooltip"
                      className="absolute left-[calc(100%+12px)] top-1/2 -translate-y-1/2
                        bg-slate-900 text-white text-xs font-semibold
                        px-2.5 py-1.5 rounded-lg whitespace-nowrap shadow-(--shadow-elevated)
                        z-50 pointer-events-none animate-in fade-in zoom-in-95 duration-150 flex items-center"
                    >
                      <span>
                        {item.label} {item.badge && `(${item.badge})`}
                      </span>
                      <span className="absolute -left-1 top-1/2 -translate-y-1/2 border-4 border-transparent border-r-slate-900" />
                    </span>
                  )}
                </div>
              );
            }

            return (
              <div
                key={item.to}
                className="relative"
                onMouseEnter={() => isCollapsed && setActiveTooltip(item.to)}
                onMouseLeave={() => setActiveTooltip(null)}
              >
                <NavLink
                  to={item.to}
                  onFocus={() => isCollapsed && setActiveTooltip(item.to)}
                  onBlur={() => setActiveTooltip(null)}
                  aria-label={item.label}
                  className={getNavItemClasses}
                >
                  {({ isActive }) => (
                    <>
                      <Icon
                        size={18}
                        strokeWidth={2.1}
                        className={`shrink-0 transition-colors ${
                          isActive
                            ? "text-white opacity-95"
                            : "text-slate-400 group-hover:text-slate-700"
                        }`}
                      />

                      {/* Label slides smoothly left-to-right on expand & right-to-left on collapse */}
                      <span
                        className={`text-sm whitespace-nowrap overflow-hidden transition-all duration-300 ${slideEasing} ${
                          isCollapsed
                            ? "max-w-0 opacity-0 -translate-x-2 ml-0"
                            : "max-w-40 opacity-100 translate-x-0 ml-2.5"
                        }`}
                      >
                        {item.label}
                      </span>
                    </>
                  )}
                </NavLink>

                {isCollapsed && activeTooltip === item.to && (
                  <span
                    role="tooltip"
                    className="absolute left-[calc(100%+12px)] top-1/2 -translate-y-1/2
                      bg-slate-900 text-white text-xs font-semibold
                      px-2.5 py-1.5 rounded-lg whitespace-nowrap shadow-(--shadow-elevated)
                      z-50 pointer-events-none animate-in fade-in zoom-in-95 duration-150 flex items-center"
                  >
                    <span>{item.label}</span>
                    <span className="absolute -left-1 top-1/2 -translate-y-1/2 border-4 border-transparent border-r-slate-900" />
                  </span>
                )}
              </div>
            );
          })}
        </nav>

        {/* Bottom Section: Internal Divider & Settings */}
        <div className="px-3 pb-4 pt-2 border-t border-slate-100 shrink-0">
          <div
            className="relative"
            onMouseEnter={() =>
              isCollapsed && setActiveTooltip(settingsNavItem.to)
            }
            onMouseLeave={() => setActiveTooltip(null)}
          >
            <NavLink
              to={settingsNavItem.to}
              onFocus={() =>
                isCollapsed && setActiveTooltip(settingsNavItem.to)
              }
              onBlur={() => setActiveTooltip(null)}
              aria-label={settingsNavItem.label}
              className={getNavItemClasses}
            >
              {({ isActive }) => {
                const SettingsIcon = settingsNavItem.icon;
                return (
                  <>
                    <SettingsIcon
                      size={18}
                      strokeWidth={2.1}
                      className={`shrink-0 transition-colors ${
                        isActive
                          ? "text-white opacity-95"
                          : "text-slate-400 group-hover:text-slate-700"
                      }`}
                    />

                    <span
                      className={`text-sm whitespace-nowrap overflow-hidden transition-all duration-300 ${slideEasing} ${
                        isCollapsed
                          ? "max-w-0 opacity-0 -translate-x-2 ml-0"
                          : "max-w-40 opacity-100 translate-x-0 ml-2.5"
                      }`}
                    >
                      {settingsNavItem.label}
                    </span>
                  </>
                );
              }}
            </NavLink>

            {isCollapsed && activeTooltip === settingsNavItem.to && (
              <span
                role="tooltip"
                className="absolute left-[calc(100%+12px)] top-1/2 -translate-y-1/2
                  bg-slate-900 text-white text-xs font-semibold
                  px-2.5 py-1.5 rounded-lg whitespace-nowrap shadow-(--shadow-elevated)
                  z-50 pointer-events-none animate-in fade-in zoom-in-95 duration-150 flex items-center"
              >
                <span>{settingsNavItem.label}</span>
                <span className="absolute -left-1 top-1/2 -translate-y-1/2 border-4 border-transparent border-r-slate-900" />
              </span>
            )}
          </div>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
