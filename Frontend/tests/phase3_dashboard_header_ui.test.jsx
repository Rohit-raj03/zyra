import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToString } from "react-dom/server";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { configureStore } from "@reduxjs/toolkit";
import { Bell, FolderKanban, History } from "lucide-react";

import authReducer from "../src/features/auth/store/authSlice.js";
import taskReducer from "../src/features/tasks/store/taskSlice.js";
import projectReducer from "../src/features/projects/store/projectSlice.js";
import adminReducer from "../src/features/admin/store/adminSlice.js";

import { StatCard } from "../src/features/dashboard/components/StatCard.jsx";
import { StatsOverviewCards } from "../src/features/dashboard/components/StatsOverviewCards.jsx";
import { SegmentedTabs } from "../src/shared/components/ui/SegmentedTabs.jsx";
import { ProgressBar } from "../src/shared/components/ui/ProgressBar.jsx";
import { ThinScrollbar } from "../src/shared/components/ui/ThinScrollbar.jsx";
import { Navbar } from "../src/shared/components/layout/Navbar.jsx";
import { ProfileDropdown } from "../src/shared/components/layout/ProfileDropdown.jsx";
import {
  NotificationDropdown,
  NotificationsDropdown,
} from "../src/features/notifications/components/NotificationDropdown.jsx";

function createTestStore() {
  return configureStore({
    reducer: {
      auth: authReducer,
      tasks: taskReducer,
      projects: projectReducer,
      admin: adminReducer,
    },
    preloadedState: {
      auth: {
        user: {
          _id: "u1",
          name: "Alex Rivera",
          email: "alex@cloudagentra.com",
          role: "admin",
        },
        token: "test-token",
        isAuthenticated: true,
        authChecked: true,
        loading: false,
        error: null,
      },
    },
  });
}

describe("Phase 3 — Dashboard KPIs, SegmentedTabs, Layout & Header UI Alignment", () => {
  it("StatsOverviewCards renders standardized KPI titles and conditional Overdue badge (On schedule vs Action needed)", () => {
    const onScheduleHtml = renderToString(
      <StatsOverviewCards
        projectMetrics={{
          totalProjects: 4,
          completedProjects: 1,
          activeProjects: 3,
          overdueProjects: 0,
          projectDonePercent: 25,
        }}
        taskMetrics={{
          totalTasks: 10,
          completedTasks: 6,
          inProgressAndTodoCount: 4,
          overdueCount: 0,
          dueTodayCount: 1,
          taskDonePercent: 60,
        }}
        activeTaskFilter="ALL"
        onSelectFilter={() => {}}
      />,
    );

    assert.match(onScheduleHtml, /Total Projects/);
    assert.match(onScheduleHtml, /Total Assigned/);
    assert.match(onScheduleHtml, /In Progress \/ Todo/);
    assert.match(onScheduleHtml, />Overdue</);
    assert.match(onScheduleHtml, /On schedule/);
    assert.doesNotMatch(onScheduleHtml, /Action needed/);

    const actionNeededHtml = renderToString(
      <StatsOverviewCards
        projectMetrics={{ totalProjects: 2 }}
        taskMetrics={{ totalTasks: 5, overdueCount: 2 }}
        activeTaskFilter="OVERDUE"
        onSelectFilter={() => {}}
      />,
    );
    assert.match(actionNeededHtml, /Action needed/);
    assert.doesNotMatch(actionNeededHtml, /On schedule/);
  });

  it("StatCard renders p-4 sm:p-5, aria-pressed on clickable buttons, hover shadow, and aria-hidden icon", () => {
    const html = renderToString(
      <StatCard
        title="Total Assigned"
        icon={FolderKanban}
        onClick={() => {}}
        isActive={true}
      >
        <span>12</span>
      </StatCard>,
    );
    assert.match(html, /p-4 sm:p-5/);
    assert.match(html, /aria-pressed="true"/);
    assert.match(html, /aria-hidden="true"/);

    const staticHtml = renderToString(
      <StatCard title="Total Projects" icon={FolderKanban}>
        <span>04</span>
      </StatCard>,
    );
    assert.match(staticHtml, /hover:shadow-\(--shadow-card-hover\)/);
  });

  it("SegmentedTabs renders dynamic gridTemplateColumns for 2/3/5 tabs, tab.icon, and tab.count pills", () => {
    const twoTabHtml = renderToString(
      <SegmentedTabs
        tabs={[
          { id: "updates", label: "Updates", icon: Bell },
          { id: "logs", label: "My Logs", icon: History },
        ]}
        activeTab="updates"
        onChange={() => {}}
        fullWidthGrid={true}
      />,
    );
    assert.match(twoTabHtml, /grid-template-columns:repeat\(2, minmax\(0, 1fr\)\)/);
    assert.match(twoTabHtml, /aria-hidden="true"/);

    const fiveTabHtml = renderToString(
      <SegmentedTabs
        tabs={[
          { id: "a", label: "All Mine", count: 8 },
          { id: "b", label: "In Progress", count: 3 },
          { id: "c", label: "Overdue", count: 1 },
          { id: "d", label: "Due Today", count: 2 },
          { id: "e", label: "Completed", count: 4 },
        ]}
        activeTab="a"
        onChange={() => {}}
        fullWidthGrid={true}
      />,
    );
    assert.match(fiveTabHtml, /grid-template-columns:repeat\(5, minmax\(0, 1fr\)\)/);
    assert.match(fiveTabHtml, /tabular-nums/);
    assert.match(fiveTabHtml, />8</);
  });

  it("ProgressBar defaults to primary and preserves indigo/purple aliases", () => {
    const defaultHtml = renderToString(<ProgressBar progress={50} />);
    assert.match(defaultHtml, /from-primary to-primary-hover/);
    assert.match(defaultHtml, /bg-surface-subtle/);

    const indigoHtml = renderToString(<ProgressBar progress={40} color="indigo" />);
    assert.match(indigoHtml, /from-primary to-primary-hover/);

    const purpleHtml = renderToString(<ProgressBar progress={60} color="purple" />);
    assert.match(purpleHtml, /from-primary to-primary-hover/);
  });

  it("ThinScrollbar and MainLayout match design.md classes", () => {
    const scrollHtml = renderToString(
      <ThinScrollbar className="max-h-96">
        <div>Item</div>
      </ThinScrollbar>,
    );
    assert.match(scrollHtml, /thin-scrollbar overflow-y-auto max-h-96/);

    const mainLayoutSource = fs.readFileSync(
      path.resolve("src/shared/components/layout/MainLayout.jsx"),
      "utf8",
    );
    assert.match(mainLayoutSource, /p-4 sm:p-6/);
  });

  it("Navbar uses bg-surface-input, borderless w-9 h-9 hamburger, Zyra wordmark, and ThinScrollbar", () => {
    const store = createTestStore();
    const html = renderToString(
      <Provider store={store}>
        <MemoryRouter>
          <Navbar onToggleSidebar={() => {}} />
        </MemoryRouter>
      </Provider>,
    );
    assert.match(html, /border-b border-slate-100/);
    assert.match(html, /w-9 h-9 rounded-lg border-0 bg-transparent/);
    assert.match(html, /Zyra/);
    assert.match(html, /bg-surface-input/);
    assert.doesNotMatch(html, /#F4F7FB/);

    const navbarSource = fs.readFileSync(
      path.resolve("src/shared/components/layout/Navbar.jsx"),
      "utf8",
    );
    assert.match(navbarSource, /<ThinScrollbar/);
    assert.match(navbarSource, /new AbortController\(\)/);
  });

  it("NotificationDropdown uses borderless resting trigger, SegmentedTabs, ThinScrollbar, and NotificationsDropdown alias", () => {
    assert.equal(NotificationsDropdown, NotificationDropdown);
    const store = createTestStore();
    const html = renderToString(
      <Provider store={store}>
        <MemoryRouter>
          <NotificationDropdown />
        </MemoryRouter>
      </Provider>,
    );
    assert.match(html, /relative w-9 h-9 rounded-lg border-0 bg-transparent/);
    assert.doesNotMatch(html, /t-surface-neutral/);

    const notifSource = fs.readFileSync(
      path.resolve("src/features/notifications/components/NotificationDropdown.jsx"),
      "utf8",
    );
    assert.match(notifSource, /<SegmentedTabs/);
    assert.match(notifSource, /<ThinScrollbar/);
    assert.match(notifSource, /px-3 py-2 rounded-lg/);
  });

  it("ProfileDropdown uses borderless hover trigger, Avatar reuse, p-1.5/px-3 py-2 rounded-lg, and presence statuses", () => {
    const html = renderToString(
      <MemoryRouter>
        <ProfileDropdown
          user={{
            name: "Alex Rivera",
            email: "alex@cloudagentra.com",
            role: "admin",
          }}
        />
      </MemoryRouter>,
    );
    assert.match(html, /px-2 py-1\.5 border-0 bg-transparent hover:bg-slate-100\/80 rounded-lg/);
    assert.match(html, /bg-primary\/12 text-primary/);
    assert.match(html, /ring-2 ring-white/);

    const profileSource = fs.readFileSync(
      path.resolve("src/shared/components/layout/ProfileDropdown.jsx"),
      "utf8",
    );
    assert.match(profileSource, /size="md"/);
    assert.match(profileSource, /shadow-\(--shadow-elevated\).*p-1\.5/);
    assert.match(profileSource, /px-3 py-2 rounded-lg/);
    assert.match(profileSource, /Do Not Disturb/);
    assert.match(profileSource, /Invisible/);
    assert.match(profileSource, /rounded-md bg-primary\/12 text-primary/);
  });
});
