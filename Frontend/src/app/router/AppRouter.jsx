import React, { Suspense, useEffect } from "react";
import {
  createBrowserRouter,
  RouterProvider,
  Navigate,
} from "react-router-dom";
import { ROUTES } from "./routes.js";
import { ProtectedRoute } from "./ProtectedRoute.jsx";
import { PublicRoute } from "./PublicRoute.jsx";
import { MainLayout } from "../../shared/components/layout/MainLayout.jsx";
import { PageLoadingFallback } from "../../shared/components/ui/PageLoadingFallback.jsx";
import { RouteErrorBoundary } from "../../shared/components/ui/RouteErrorBoundary.jsx";
import { BRAND } from "../../shared/constants/branding.js";

const ROUTE_TITLES = [
  { prefix: ROUTES.LOGIN, title: `Sign In | ${BRAND.COMPANY_NAME}` },
  { prefix: ROUTES.REGISTER, title: `Create Account | ${BRAND.COMPANY_NAME}` },
  {
    prefix: ROUTES.FORGOT_PASSWORD,
    title: `Forgot Password | ${BRAND.COMPANY_NAME}`,
  },
  {
    prefix: ROUTES.RESET_PASSWORD,
    title: `Reset Password | ${BRAND.COMPANY_NAME}`,
  },
  {
    prefix: ROUTES.ACCEPT_INVITATION,
    title: `Accept Invitation | ${BRAND.COMPANY_NAME}`,
  },
  {
    prefix: ROUTES.ADMIN_EMPLOYEES,
    title: `Employees | ${BRAND.PRODUCT_NAME}`,
  },
  { prefix: ROUTES.ADMIN, title: `Admin Console | ${BRAND.PRODUCT_NAME}` },
  { prefix: ROUTES.CREATE_TASK, title: `Create Task | ${BRAND.PRODUCT_NAME}` },
  { prefix: ROUTES.TASKS, title: `Tasks | ${BRAND.PRODUCT_NAME}` },
  { prefix: ROUTES.PROJECTS, title: `Projects | ${BRAND.PRODUCT_NAME}` },
  { prefix: ROUTES.TEAM, title: `Team | ${BRAND.PRODUCT_NAME}` },
  { prefix: ROUTES.TIMELINE, title: `Timeline | ${BRAND.PRODUCT_NAME}` },
  { prefix: ROUTES.FILES, title: `Files | ${BRAND.PRODUCT_NAME}` },
  { prefix: ROUTES.MESSAGES, title: `Messages | ${BRAND.PRODUCT_NAME}` },
  { prefix: ROUTES.PROFILE, title: `Profile | ${BRAND.PRODUCT_NAME}` },
  { prefix: ROUTES.SETTINGS, title: `Settings | ${BRAND.PRODUCT_NAME}` },
  { prefix: ROUTES.DASHBOARD, title: `Dashboard | ${BRAND.PRODUCT_NAME}` },
];

const syncDocumentTitle = (pathname = "") => {
  if (typeof document === "undefined") return;
  const matched = ROUTE_TITLES.find((entry) =>
    pathname.startsWith(entry.prefix),
  );
  document.title = matched
    ? matched.title
    : `${BRAND.PRODUCT_NAME} — ${BRAND.PRODUCT_TAGLINE}`;
};

// Safe lazy loading: automatically supports both default and named component exports
const safeLazy = (importFn) =>
  React.lazy(async () => {
    const mod = await importFn();
    const component =
      mod.default ||
      Object.values(mod).find((val) => typeof val === "function") ||
      mod;
    return { default: component };
  });

// Lazy-loaded route pages for on-demand bundle splitting
const LoginPage = safeLazy(() => import("../../pages/auth/LoginPage.jsx"));
const RegisterPage = safeLazy(
  () => import("../../pages/auth/RegisterPage.jsx"),
);
const ForgotPasswordPage = safeLazy(
  () => import("../../pages/auth/ForgotPasswordPage.jsx"),
);
const ResetPasswordPage = safeLazy(
  () => import("../../pages/auth/ResetPasswordPage.jsx"),
);
const DashboardPage = safeLazy(
  () => import("../../pages/dashboard/DashboardPage.jsx"),
);
const TasksPage = safeLazy(() => import("../../pages/tasks/TasksPage.jsx"));
const CreateTaskPage = safeLazy(
  () => import("../../pages/tasks/CreateTaskPage.jsx"),
);
const TaskDetailsPage = safeLazy(
  () => import("../../pages/tasks/TaskDetailsPage.jsx"),
);
const ProjectsPage = safeLazy(
  () => import("../../pages/projects/ProjectsPage.jsx"),
);
const ProjectDetailsPage = safeLazy(
  () => import("../../pages/projects/ProjectDetailsPage.jsx"),
);
const TeamPage = safeLazy(() => import("../../pages/team/TeamPage.jsx"));
const TimelinePage = safeLazy(
  () => import("../../pages/timeline/TimelinePage.jsx"),
);
const FilesPage = safeLazy(() => import("../../pages/files/FilesPage.jsx"));
const MessagesPage = safeLazy(
  () => import("../../pages/messages/MessagesPage.jsx"),
);
const ProfilePage = safeLazy(
  () => import("../../pages/profile/ProfilePage.jsx"),
);
const SettingsPage = safeLazy(
  () => import("../../pages/settings/SettingsPage.jsx"),
);
const AdminDashboardPage = safeLazy(
  () => import("../../pages/admin/AdminDashboardPage.jsx"),
);
const EmployeeManagementPage = safeLazy(
  () => import("../../pages/admin/EmployeeManagementPage.jsx"),
);
const AcceptInvitationPage = safeLazy(
  () => import("../../pages/auth/AcceptInvitationPage.jsx"),
);

const withSuspense = (Component, message) => (
  <Suspense fallback={<PageLoadingFallback message={message} />}>
    <Component />
  </Suspense>
);

const router = createBrowserRouter([
  {
    path: ROUTES.LOGIN,
    element: (
      <PublicRoute>{withSuspense(LoginPage, "Loading login...")}</PublicRoute>
    ),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: ROUTES.REGISTER,
    element: (
      <PublicRoute>
        {withSuspense(RegisterPage, "Loading registration...")}
      </PublicRoute>
    ),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: ROUTES.FORGOT_PASSWORD,
    element: (
      <PublicRoute>
        {withSuspense(ForgotPasswordPage, "Loading password recovery...")}
      </PublicRoute>
    ),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: ROUTES.RESET_PASSWORD,
    element: withSuspense(ResetPasswordPage, "Loading password reset..."),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: ROUTES.ACCEPT_INVITATION,
    element: withSuspense(AcceptInvitationPage, "Loading invitation..."),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: ROUTES.HOME,
    element: <ProtectedRoute />,
    errorElement: <RouteErrorBoundary />,
    children: [
      {
        element: <ProtectedRoute allowedRoles={["admin", "manager"]} />,
        children: [
          {
            path: ROUTES.ADMIN,
            element: withSuspense(
              AdminDashboardPage,
              "Loading admin dashboard...",
            ),
          },
        ],
      },

      {
        element: <ProtectedRoute allowedRoles={["admin"]} />,
        children: [
          {
            path: ROUTES.ADMIN_EMPLOYEES,
            element: withSuspense(
              EmployeeManagementPage,
              "Loading employee management...",
            ),
          },
        ],
      },
      {
        element: <MainLayout />,
        children: [
          {
            index: true,
            element: <Navigate to={ROUTES.DASHBOARD} replace />,
          },
          {
            path: ROUTES.DASHBOARD,
            element: withSuspense(DashboardPage, "Loading dashboard..."),
          },
          {
            path: ROUTES.TASKS,
            element: withSuspense(TasksPage, "Loading tasks..."),
          },
          {
            path: ROUTES.CREATE_TASK,
            element: withSuspense(CreateTaskPage, "Loading task editor..."),
          },
          {
            path: ROUTES.TASK_DETAILS(":id"),
            element: withSuspense(TaskDetailsPage, "Loading task details..."),
          },
          {
            path: ROUTES.PROJECTS,
            element: withSuspense(ProjectsPage, "Loading projects..."),
          },
          {
            path: ROUTES.PROJECT_DETAILS(":id"),
            element: withSuspense(
              ProjectDetailsPage,
              "Loading project details...",
            ),
          },
          {
            path: ROUTES.TEAM,
            element: withSuspense(TeamPage, "Loading team..."),
          },
          {
            path: ROUTES.TIMELINE,
            element: withSuspense(TimelinePage, "Loading timeline..."),
          },
          {
            path: ROUTES.FILES,
            element: withSuspense(FilesPage, "Loading files..."),
          },
          {
            path: ROUTES.MESSAGES,
            element: withSuspense(MessagesPage, "Loading messages..."),
          },
          {
            path: ROUTES.PROFILE,
            element: withSuspense(ProfilePage, "Loading profile..."),
          },
          {
            path: ROUTES.SETTINGS,
            element: withSuspense(SettingsPage, "Loading settings..."),
          },
        ],
      },
    ],
  },
  {
    path: "*",
    element: <Navigate to={ROUTES.LOGIN} replace />,
  },
]);

export const AppRouter = () => {
  useEffect(() => {
    syncDocumentTitle(router.state.location.pathname);
    return router.subscribe((state) => {
      syncDocumentTitle(state.location.pathname);
    });
  }, []);

  return <RouterProvider router={router} />;
};

export default AppRouter;
