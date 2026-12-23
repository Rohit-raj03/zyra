import React, { useState, useEffect, useCallback, useMemo } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import { PageHeader } from "../../shared/components/layout/PageHeader.jsx";
import { Card } from "../../shared/components/ui/Card.jsx";
import { Button } from "../../shared/components/ui/Button.jsx";
import { Avatar } from "../../shared/components/ui/Avatar.jsx";
import { IntegrationCard } from "../../features/settings/components/IntegrationCard.jsx";
import { integrationService } from "../../features/settings/services/integration.service.js";

import { ROUTES } from "../../shared/constants/routes.js";
import { useAuth } from "../../features/auth/hooks/useAuth.js";
import { authService } from "../../features/auth/services/auth.service.js";
import { updateUserProfile } from "../../features/auth/store/authSlice.js";
import { apiClient } from "../../shared/api/apiClient.js";
import { showToast } from "../../shared/utils/toast.js";
import { useWeatherSkyBg } from "../../shared/utils/weatherSkyBg.js";
import {
  User,
  Shield,
  Bell,
  Plug,
  ChevronRight,
  CheckCircle2,
} from "lucide-react";

const DEFAULT_NOTIFICATIONS = {
  assignedTasks: true,
  weeklyDigest: true,
  directMessages: true,
  projectMilestones: false,
};

/**
 * Presentation Layer: SettingsPage
 * Layer: pages/settings/
 * Responsibility: Workspace and system settings hub with direct links to Profile Settings, security options, server-backed notification controls, and appearance.
 */
export const SettingsPage = () => {
  const { user } = useAuth();
  const dispatch = useDispatch();
  const location = useLocation();
  const navigate = useNavigate();

  const [notifications, setNotifications] = useState(() => ({
    ...DEFAULT_NOTIFICATIONS,
    ...(user?.notificationPreferences || {}),
  }));

  const [savedNotice, setSavedNotice] = useState(false);
  // Local-only display preference: instant apply, never part of the server payload.
  const [weatherSkyBg, setWeatherSkyBg] = useWeatherSkyBg();

  const [integrationsLoading, setIntegrationsLoading] = useState(false);
  const [activeIntegrationAction, setActiveIntegrationAction] = useState(null);
  const [integrationErrors, setIntegrationErrors] = useState({});

  const refreshUserData = useCallback(async () => {
    setIntegrationsLoading(true);
    try {
      const res = await authService.getCurrentUser();
      const freshUser = res?.user || res?.data?.user;
      if (freshUser) {
        dispatch(updateUserProfile(freshUser));
      }
    } catch {
      // Keep existing Redux user state on transient failure
    } finally {
      setIntegrationsLoading(false);
    }
  }, [dispatch]);

  useEffect(() => {
    refreshUserData();
  }, [refreshUserData]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const calendarStatus = params.get("calendar");
    const provider = params.get("integration");
    const status = params.get("status");
    const errorMsg = params.get("error") || params.get("reason");

    const isSuccess =
      calendarStatus === "connected" ||
      (provider === "google-calendar" && status === "success");
    const isError =
      calendarStatus === "error" ||
      (provider === "google-calendar" && status === "error");

    if (isSuccess || isError) {
      if (isSuccess) {
        showToast.success("Google Calendar connected successfully.");
        setIntegrationErrors((prev) => ({ ...prev, googleCalendar: "" }));
      } else {
        const msg = errorMsg
          ? decodeURIComponent(errorMsg)
          : "Failed to connect Google Calendar. Please try again.";
        showToast.error(msg);
        setIntegrationErrors((prev) => ({ ...prev, googleCalendar: msg }));
      }
      refreshUserData();
      params.delete("calendar");
      params.delete("integration");
      params.delete("status");
      params.delete("error");
      params.delete("reason");
      const nextSearch = params.toString();
      navigate(
        {
          pathname: location.pathname,
          search: nextSearch ? `?${nextSearch}` : "",
          hash: location.hash || "#integrations",
        },
        { replace: true }
      );
    }
  }, [location.pathname, location.search, location.hash, navigate, refreshUserData]);

  useEffect(() => {
    if (location.hash === "#integrations") {
      const el = document.getElementById("integrations");
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  }, [location.hash]);

  const handleConnectGoogleCalendar = useCallback(() => {
    setIntegrationErrors((prev) => ({ ...prev, googleCalendar: "" }));
    setActiveIntegrationAction("googleCalendar");
    window.location.href = integrationService.getGoogleCalendarConnectUrl();
  }, []);

  const handleDisconnectGoogleCalendar = useCallback(async () => {
    setIntegrationErrors((prev) => ({ ...prev, googleCalendar: "" }));
    setActiveIntegrationAction("googleCalendar");
    try {
      await integrationService.disconnectGoogleCalendar();
      await refreshUserData();
      showToast.success("Google Calendar disconnected.");
    } catch (err) {
      const msg = err?.message || "Failed to disconnect Google Calendar.";
      setIntegrationErrors((prev) => ({ ...prev, googleCalendar: msg }));
      showToast.error(err, "Failed to disconnect Google Calendar.");
    } finally {
      setActiveIntegrationAction(null);
    }
  }, [refreshUserData]);

  const isGoogleCalendarConnected = Boolean(user?.isGoogleCalendarConnected);

  const integrations = useMemo(
    () => [
      {
        id: "googleCalendar",
        name: "Google Calendar",
        icon: (
          <img
            src="/Google_Meet_icon.svg"
            alt="Google Calendar"
            className="w-6 h-6 object-contain"
          />
        ),
        description:
          "Connect your Google Calendar to automatically create Google Meet links and sync scheduled meetings.",
        connected: isGoogleCalendarConnected,
        onConnect: handleConnectGoogleCalendar,
        onDisconnect: handleDisconnectGoogleCalendar,
        loading:
          integrationsLoading || activeIntegrationAction === "googleCalendar",
        error: integrationErrors.googleCalendar || "",
      },
      {
        id: "github",
        name: "GitHub",
        icon: (
          <svg
            viewBox="0 0 24 24"
            className="w-5 h-5 text-slate-800"
            fill="currentColor"
            aria-hidden="true"
          >
            <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
          </svg>
        ),
        description:
          "Link repositories, pull requests, and commits directly to your ZYRA projects and tasks.",
        connected: false,
        comingSoon: true,
        disabled: true,
      },
    ],
    [
      isGoogleCalendarConnected,
      integrationsLoading,
      activeIntegrationAction,
      integrationErrors.googleCalendar,
      handleConnectGoogleCalendar,
      handleDisconnectGoogleCalendar,
    ]
  );

  useEffect(() => {
    let mounted = true;
    apiClient
      .get("/users/profile")
      .then((res) => {
        if (!mounted) return;
        const prefs = res?.user?.notificationPreferences;
        if (prefs && typeof prefs === "object") {
          setNotifications((prev) => ({ ...prev, ...prefs }));
          dispatch(updateUserProfile({ notificationPreferences: prefs }));
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [dispatch]);

  const handleToggle = (key) => {
    setNotifications((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      const res = await apiClient.put("/users/profile", {
        notificationPreferences: notifications,
      });
      if (res?.user?.notificationPreferences) {
        dispatch(
          updateUserProfile({
            notificationPreferences: res.user.notificationPreferences,
          })
        );
      }
      setSavedNotice(true);
      showToast.success("Workspace preferences saved to server.");
      setTimeout(() => setSavedNotice(false), 3000);
    } catch (err) {
      showToast.error(err, "Failed to save notification preferences.");
    }
  };

  const displayName = user?.name || "Team Member";
  const displayUsername =
    user?.username || (user?.email ? user.email.split("@")[0] : "member");
  const displayJob = user?.jobTitle || "Team Member";
  const displayEmail = user?.email || "";
  const displayAvatar = user?.avatar;

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-16">
      {/* 1. Page Header */}
      <PageHeader
        title="Settings"
        subtitle="Manage your personal profile, security credentials, and workspace preferences."
      />

      {savedNotice && (
        <div className="p-4 rounded-3xl bg-emerald-50 border border-emerald-100 text-emerald-800 text-xs font-semibold flex items-center gap-3 animate-in fade-in duration-200">
          <CheckCircle2 size={18} className="text-emerald-500 shrink-0" />
          <span>Workspace preferences saved successfully.</span>
        </div>
      )}

      {/* 2. Primary Profile Settings Link Card */}
      <Card className="p-6 md:p-8 bg-linear-to-r from-white via-white to-indigo-50/40 border border-indigo-100/80 shadow-md shadow-indigo-100/30">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="relative">
              <Avatar
                src={displayAvatar}
                name={displayName}
                email={displayEmail}
                size="lg"
                className="w-16 h-16 rounded-2xl ring-4 ring-indigo-50 shadow-sm"
              />
              <span className="absolute bottom-0 right-0 w-3 h-3 bg-emerald-500 rounded-full ring-2 ring-white" />
            </div>

            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-slate-900">
                  {displayName}
                </h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-primary border border-indigo-100">
                  @{displayUsername}
                </span>
              </div>
              <p className="text-xs text-slate-500 font-medium">{displayJob}</p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {displayEmail}
              </p>
            </div>
          </div>

          {/* Action Link to Profile Page */}
          <Link
            to={ROUTES.PROFILE}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-primary hover:bg-primary-hover text-white text-xs font-bold shadow-md shadow-indigo-200 transition-all hover:scale-[1.02] active:scale-98 shrink-0"
          >
            <User size={15} />
            <span>Profile Settings</span>
            <ChevronRight size={15} />
          </Link>
        </div>
      </Card>

      {/* 3. Settings Navigation Shortcuts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Profile & Identity Shortcut */}
        <Link
          to={ROUTES.PROFILE}
          className="p-6 bg-white rounded-3xl border border-slate-100 hover:border-indigo-200 hover:shadow-md transition-all group flex items-start justify-between"
        >
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-2xl bg-indigo-50 text-primary flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <User size={20} />
            </div>
            <div>
              <h4 className="font-bold text-sm text-slate-900 group-hover:text-primary transition-colors">
                Personal Information
              </h4>
              <p className="text-xs text-slate-400 mt-1">
                Edit your photo, name, username, bio, job title, and timezone.
              </p>
            </div>
          </div>
          <ChevronRight
            size={18}
            className="text-slate-300 group-hover:text-primary transition-colors shrink-0 mt-1"
          />
        </Link>

        {/* Security & Credentials Shortcut */}
        <Link
          to={ROUTES.PROFILE}
          className="p-6 bg-white rounded-3xl border border-slate-100 hover:border-indigo-200 hover:shadow-md transition-all group flex items-start justify-between"
        >
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <Shield size={20} />
            </div>
            <div>
              <h4 className="font-bold text-sm text-slate-900 group-hover:text-primary transition-colors">
                Account & Security
              </h4>
              <p className="text-xs text-slate-400 mt-1">
                Manage password updates, 2FA authenticator, and verified emails.
              </p>
            </div>
          </div>
          <ChevronRight
            size={18}
            className="text-slate-300 group-hover:text-primary transition-colors shrink-0 mt-1"
          />
        </Link>
      </div>

      {/* 4. Integrations Section */}
      <section id="integrations" className="scroll-mt-24">
        <Card className="p-6 md:p-8 space-y-5">
          <div className="border-b border-slate-100 pb-4 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-primary flex items-center justify-center">
              <Plug size={18} />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 tracking-tight">
                Integrations
              </h3>
              <p className="text-xs text-slate-400">
                Connect external apps and services to streamline your workflow.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {integrations.map((integration) => (
              <IntegrationCard
                key={integration.id}
                name={integration.name}
                icon={integration.icon}
                description={integration.description}
                connected={integration.connected}
                onConnect={integration.onConnect}
                onDisconnect={integration.onDisconnect}
                loading={integration.loading}
                error={integration.error}
                disabled={integration.disabled}
                comingSoon={integration.comingSoon}
              />
            ))}
          </div>
        </Card>
      </section>

      {/* 5. Notification Preferences Form */}
      <form onSubmit={handleSave}>
        <Card className="p-6 md:p-8 space-y-6">
          <div className="border-b border-slate-100 pb-4 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-cyan-50 text-cyan-600 flex items-center justify-center">
              <Bell size={18} />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 tracking-tight">
                Notification Preferences
              </h3>
              <p className="text-xs text-slate-400">
                Choose when and how ZYRA notifies you of activity.
              </p>
            </div>
          </div>

          <div className="space-y-4 divide-y divide-slate-50">
            <div className="flex items-center justify-between pt-3">
              <div>
                <h5 className="text-xs font-bold text-slate-800">
                  Task Assignments & Comments
                </h5>
                <p className="text-[11px] text-slate-400">
                  Notify me when someone assigns or comments on my task.
                </p>
              </div>
              <input
                type="checkbox"
                checked={notifications.assignedTasks}
                onChange={() => handleToggle("assignedTasks")}
                className="w-4 h-4 rounded text-primary focus:ring-indigo-500 cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between pt-4">
              <div>
                <h5 className="text-xs font-bold text-slate-800">
                  Direct Messages & Mentions
                </h5>
                <p className="text-[11px] text-slate-400">
                  Receive desktop alerts when teammates send direct messages.
                </p>
              </div>
              <input
                type="checkbox"
                checked={notifications.directMessages}
                onChange={() => handleToggle("directMessages")}
                className="w-4 h-4 rounded text-primary focus:ring-indigo-500 cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between pt-4">
              <div>
                <h5 className="text-xs font-bold text-slate-800">
                  Project Milestones
                </h5>
                <p className="text-[11px] text-slate-400">
                  Daily digests of sprint deliverables and timeline completions.
                </p>
              </div>
              <input
                type="checkbox"
                checked={notifications.projectMilestones}
                onChange={() => handleToggle("projectMilestones")}
                className="w-4 h-4 rounded text-primary focus:ring-indigo-500 cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between pt-4">
              <div>
                <h5 className="text-xs font-bold text-slate-800">
                  Weekly Team Digest
                </h5>
                <p className="text-[11px] text-slate-400">
                  Receive a weekly summary email of team performance.
                </p>
              </div>
              <input
                type="checkbox"
                checked={notifications.weeklyDigest}
                onChange={() => handleToggle("weeklyDigest")}
                className="w-4 h-4 rounded text-primary focus:ring-indigo-500 cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between pt-4">
              <div>
                <h5 className="text-xs font-bold text-slate-800">
                  Dynamic Weather Sky Background
                </h5>
                <p className="text-[11px] text-slate-400">
                  Show animated day, night, and live weather sky backdrops behind
                  the dashboard weather &amp; clock widget.
                </p>
              </div>
              <input
                type="checkbox"
                checked={weatherSkyBg}
                onChange={(event) => setWeatherSkyBg(event.target.checked)}
                className="w-4 h-4 rounded text-primary focus:ring-indigo-500 cursor-pointer"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-[11px] text-slate-400 font-medium">
              ZYRA — A product by CloudAgentra &middot; &copy; {new Date().getFullYear()} CloudAgentra
            </p>
            <Button
              type="submit"
              className="bg-primary hover:bg-primary-hover text-white text-xs font-bold rounded-lg shadow-md shadow-indigo-200"
            >
              Save Preferences
            </Button>
          </div>
        </Card>
      </form>
    </div>
  );
};

export default SettingsPage;
