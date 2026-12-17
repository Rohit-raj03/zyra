import React, { useState, useCallback } from "react";
import { useNavigate, Link, useSearchParams } from "react-router-dom";
import {
  Menu,
  X,
  ChevronRight,
  LayoutGrid,
  ShieldAlert,
  UserPlus,
} from "lucide-react";
import { AdminSidebar } from "../../features/admin/components/AdminSidebar.jsx";
import { AdminStatsOverview } from "../../features/admin/components/AdminStatsOverview.jsx";
import { AdminTaskChart } from "../../features/admin/components/AdminTaskChart.jsx";
import { AdminProjectProgress } from "../../features/admin/components/AdminProjectProgress.jsx";
import { AdminUserManagement } from "../../features/admin/components/AdminUserManagement.jsx";
import { AdminProjectManagement } from "../../features/admin/components/AdminProjectManagement.jsx";
import { AdminTaskManagement } from "../../features/admin/components/AdminTaskManagement.jsx";
import { AdminRolesPermissions } from "../../features/admin/components/AdminRolesPermissions.jsx";
import { AdminActivityLogs } from "../../features/admin/components/AdminActivityLogs.jsx";
import { AdminOrgSettings } from "../../features/admin/components/AdminOrgSettings.jsx";
import { ManagerDashboardOverview } from "../../features/admin/components/ManagerDashboardOverview.jsx";
import { AdminTaskLogs } from "../../features/admin/components/AdminTaskLogs.jsx";
import { AdminOverdueTasks } from "../../features/admin/components/AdminOverdueTasks.jsx";
import { useAdminData } from "../../features/admin/hooks/useAdminData.js";
import { CreateProjectModal } from "../../features/projects/components/CreateProjectModal.jsx";
import { CreateTaskModal } from "../../features/tasks/components/CreateTaskModal.jsx";
import { TaskDetails } from "../../features/tasks/components/TaskDetails.jsx";
import { Modal } from "../../shared/components/ui/Modal.jsx";
import { useProjects } from "../../features/projects/hooks/useProjects.js";
import { useTasks } from "../../features/tasks/hooks/useTasks.js";
import { useAuth } from "../../features/auth/hooks/useAuth.js";
import { Avatar } from "../../shared/components/ui/Avatar.jsx";
import { ROUTES } from "../../shared/constants/routes.js";
import { useInvitations } from "../../features/team/hooks/useInvitations.js";
import { InvitationTable } from "../../features/team/components/InvitationTable.jsx";
import { AdminUserFormModal } from "../../features/admin/components/AdminUserFormModal.jsx";
import { DEFAULT_INVITE_FORM_DATA } from "../../features/admin/constants/departments.js";
import { validateUserInvitationForm } from "../../features/admin/utils/userFormValidation.js";

const MANAGER_ALLOWED_TABS = new Set([
  "overview",
  "analytics",
  "users",
  "invitations",
  "projects",
  "tasks",
  "task-logs",
  "overdue-tasks",
]);

/**
 * Presentation Layer: AdminDashboardPage
 * Layer: pages/admin/
 * Responsibility: Role-aware administrative & managerial dashboard coordinating users, projects, tasks, logs, and settings.
 */
export const AdminDashboardPage = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user: currentUser } = useAuth();
  const userRole = (currentUser?.role || "admin").toLowerCase();
  const isManager = userRole === "manager";
  const actorName =
    currentUser?.name || currentUser?.username || (isManager ? "Manager" : "Administrator");
  const {
    users,
    adminProjects,
    adminTasks,
    adminOverview,
    permissions,
    activityLogs,
    metrics,
    managerDashboard,
    orgSettings,
    addUser,
    updateUser,
    toggleUserStatus,
    removeUser,
    updatePermission,
    updateOrgSettings,
    exportWorkspace,
    deleteProject,
    updateAdminTask,
    deleteTask,
    addLog,
    refetch: refetchAdminData,
  } = useAdminData();

  const {
    invitations,
    loading: invitationsLoading,
    actionLoadingId: invitationActionId,
    fetchInvitations,
    inviteEmployee,
    resendInvitation,
    revokeInvitation,
    approveInvitation,
  } = useInvitations();

  const [isInviteEmployeeModalOpen, setIsInviteEmployeeModalOpen] = useState(false);
  const [isInviteSubmitting, setIsInviteSubmitting] = useState(false);
  const [inviteFormData, setInviteFormData] = useState(DEFAULT_INVITE_FORM_DATA);
  const [inviteFormError, setInviteFormError] = useState("");

  const handleInviteFieldChange = (field, value) => {
    setInviteFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleInviteSubmit = async (e) => {
    e.preventDefault();
    if (isInviteSubmitting) return;

    const validationError = validateUserInvitationForm({
      formData: inviteFormData,
      existingUsers: users,
      existingInvitations: invitations,
    });
    if (validationError) {
      setInviteFormError(validationError);
      return;
    }
    setInviteFormError("");
    setIsInviteSubmitting(true);
    try {
      const payload = isManager
        ? { ...inviteFormData, role: "Member" }
        : inviteFormData;
      await inviteEmployee(payload);
      setIsInviteEmployeeModalOpen(false);
      setInviteFormData(DEFAULT_INVITE_FORM_DATA);
      if (typeof refetchAdminData === "function") {
        refetchAdminData(true).catch(() => {});
      }
    } catch (err) {
      setInviteFormError(
        err?.response?.data?.message || err?.message || "Failed to send invitation."
      );
    } finally {
      setIsInviteSubmitting(false);
    }
  };

  const runInvitationAction = async (actionFn, id) => {
    try {
      await actionFn(id);
      if (typeof refetchAdminData === "function") {
        refetchAdminData(true).catch(() => {});
      }
    } catch {
      // toast already handled in useInvitations
    }
  };

  const handleRevokeInvitation = (id) => runInvitationAction(revokeInvitation, id);
  const handleApproveInvitation = (id) => runInvitationAction(approveInvitation, id);

  const handleRemoveUser = async (id) => {
    try {
      await removeUser(id);
      if (typeof fetchInvitations === "function") {
        fetchInvitations().catch(() => {});
      }
    } catch {
      // toast already handled in useAdminData
    }
  };

  const { addProject } = useProjects({ autoFetch: false });
  const { addTask } = useTasks({ autoFetch: false });

  const [activeTab, setActiveTab] = useState(
    () => searchParams.get("tab") || "overview"
  );
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  const handleSelectTab = useCallback(
    (tab) => {
      setActiveTab(tab);
      setSearchParams(tab === "overview" ? {} : { tab }, { replace: true });
    },
    [setSearchParams]
  );

  const effectiveOverdueCount = isManager
    ? managerDashboard?.summary?.overdueTasks ?? metrics?.overdueTasks ?? 0
    : metrics?.overdueTasks ?? 0;

  const isUnauthorizedTab = isManager && !MANAGER_ALLOWED_TABS.has(activeTab);

  // Modals for creation & task inspection
  const [isCreateProjectOpen, setIsCreateProjectOpen] = useState(false);
  const [isCreateTaskOpen, setIsCreateTaskOpen] = useState(false);
  const [selectedTaskForDetails, setSelectedTaskForDetails] = useState(null);

  const handleCreateProject = async (projectData) => {
    try {
      await addProject(projectData);
      addLog(actorName, "created a new project", projectData.name, "Projects");
      setIsCreateProjectOpen(false);
      refetchAdminData?.(true).catch(() => {});
    } catch {
      // Error toast handled by useProjects
    }
  };

  const handleCreateTask = async (taskData) => {
    try {
      await addTask(taskData);
      addLog(actorName, "created a new task", taskData.title, "Tasks");
      setIsCreateTaskOpen(false);
      refetchAdminData?.(true).catch(() => {});
    } catch {
      // Error toast handled by useTasks
    }
  };

  return (
    <div className="flex h-screen bg-surface-page overflow-hidden">
      {/* 1. Desktop & Mobile Admin Sidebar */}
      <div className="hidden lg:block h-full">
        <AdminSidebar
          activeTab={activeTab}
          onSelectTab={handleSelectTab}
          overdueCount={effectiveOverdueCount}
          usersCount={metrics?.totalUsers ?? users.length}
          orgName={orgSettings?.orgName}
          userRole={userRole}
        />
      </div>

      {/* Mobile Drawer */}
      {isMobileSidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            onClick={() => setIsMobileSidebarOpen(false)}
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
          />
          <div className="relative w-64 bg-white h-full z-10 animate-in slide-in-from-left duration-200">
            <button
              onClick={() => setIsMobileSidebarOpen(false)}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
            >
              <X size={18} />
            </button>
            <AdminSidebar
              activeTab={activeTab}
              onSelectTab={(tab) => {
                handleSelectTab(tab);
                setIsMobileSidebarOpen(false);
              }}
              overdueCount={effectiveOverdueCount}
              usersCount={metrics?.totalUsers ?? users.length}
              orgName={orgSettings?.orgName}
              userRole={userRole}
            />
          </div>
        </div>
      )}

      {/* 2. Main Admin Workspace Area */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Admin Top Navigation Bar */}
        <header className="h-16 px-3 sm:px-6 bg-white border-b border-slate-100 flex items-center justify-between shrink-0 select-none">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsMobileSidebarOpen(true)}
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 lg:hidden"
            >
              <Menu size={20} />
            </button>

            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <h1 className="text-sm font-bold text-slate-900">
                {isManager ? "Manager Operations Panel" : "Organization Administration"}
              </h1>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-primary hidden sm:inline-block">
                {isManager ? "Manager Scope" : "Root Access"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to={ROUTES.DASHBOARD}
              className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-primary px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 transition-colors"
            >
              <LayoutGrid size={14} />
              <span>User App</span>
            </Link>

            <div className="flex items-center gap-2.5 pl-2 border-l border-slate-100">
              <Avatar
                src={currentUser?.avatar}
                name={currentUser?.name || "Administrator"}
                size="sm"
                className="ring-2 ring-indigo-50"
              />
              <div className="hidden sm:block text-left">
                <p className="text-xs font-bold text-slate-900 leading-tight">
                  {currentUser?.name || "Administrator"}
                </p>
                <p className="text-[10px] text-purple-600 font-semibold capitalize">
                  {currentUser?.role || "Admin"}
                </p>
              </div>
            </div>
          </div>
        </header>

        {/* Dynamic Admin View Body */}
        <main className="flex-1 overflow-y-auto p-3 sm:p-6 lg:p-8 space-y-6 sm:space-y-8">
          {/* GUARDED TAB ACCESS DENIAL FOR MANAGER */}
          {isUnauthorizedTab ? (
            <div className="max-w-lg mx-auto mt-12 p-8 bg-white rounded-3xl border border-slate-100 shadow-sm text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
                <ShieldAlert size={28} />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-bold text-slate-900">
                  Access Denied
                </h2>
                <p className="text-xs text-slate-500 leading-relaxed">
                  This administrative section is restricted to system Administrators. You can manage team operations from your allowed Manager Console tabs.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleSelectTab("overview")}
                className="px-5 py-2.5 rounded-lg bg-primary hover:bg-primary-hover text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
              >
                Return to Dashboard
              </button>
            </div>
          ) : (
            <>
              {/* TAB 1: OVERVIEW */}
              {activeTab === "overview" && (
                isManager ? (
                  <ManagerDashboardOverview
                    dashboard={managerDashboard}
                    metrics={metrics}
                    projects={adminProjects}
                    onSelectTab={handleSelectTab}
                    onProjectClick={(id) =>
                      navigate(ROUTES.PROJECT_DETAILS(id))
                    }
                  />
                ) : (
                  <div className="space-y-8 max-w-7xl mx-auto">
                    <AdminStatsOverview
                      metrics={metrics}
                      invitationStats={adminOverview?.invitationStats}
                    />

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                      <div className="lg:col-span-7">
                        <AdminTaskChart
                          chartData={adminOverview?.taskVelocityChart}
                          tasks={adminTasks}
                        />
                      </div>
                      <div className="lg:col-span-5">
                        <AdminProjectProgress
                          projects={
                            adminOverview?.projectProgress?.length > 0
                              ? adminOverview.projectProgress
                              : adminProjects
                          }
                          onProjectClick={(id) =>
                            navigate(ROUTES.PROJECT_DETAILS(id))
                          }
                        />
                      </div>
                    </div>

                    {/* Employee Workload + Activity & Shortcuts */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                      <div className="lg:col-span-6 p-6 bg-white rounded-3xl border border-slate-100/90 shadow-sm space-y-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <h3 className="text-sm font-bold text-slate-900">
                              Organization Employee Workload
                            </h3>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                              Active, completed, and overdue tasks per employee
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleSelectTab("users")}
                            className="text-xs font-semibold text-primary hover:underline"
                          >
                            All Employees
                          </button>
                        </div>
                        {adminOverview?.employeeWorkload?.length > 0 ? (
                          <div className="space-y-2.5">
                            {adminOverview.employeeWorkload.slice(0, 5).map((emp) => (
                              <div
                                key={emp.userId}
                                className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-slate-50/70 border border-slate-100 text-xs"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <Avatar src={emp.avatar} name={emp.name} size="xs" />
                                  <div className="min-w-0">
                                    <p className="font-bold text-slate-800 truncate">{emp.name}</p>
                                    <p className="text-[10px] text-slate-400 truncate">
                                      {emp.jobTitle || emp.department || emp.email}
                                    </p>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0 text-[10px] font-bold">
                                  <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700">
                                    {emp.pendingTasks} pending
                                  </span>
                                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                                    {emp.completedTasks} done
                                  </span>
                                  {emp.overdueTasks > 0 && (
                                    <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-600">
                                      {emp.overdueTasks} overdue
                                    </span>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-slate-400 py-6 text-center">
                            No assigned task workload recorded yet.
                          </p>
                        )}
                      </div>

                      <div className="lg:col-span-6 p-6 bg-white rounded-3xl border border-slate-100/90 shadow-sm space-y-4">
                        <h3 className="text-sm font-bold text-slate-900">
                          Admin Shortcuts
                        </h3>
                        <div className="space-y-2">
                          <button
                            onClick={() => handleSelectTab("users")}
                            className="w-full text-left p-3 rounded-lg bg-slate-50 hover:bg-indigo-50/60 transition-colors flex items-center justify-between text-xs font-semibold text-slate-800"
                          >
                            <span>Manage All Users</span>
                            <ChevronRight size={14} className="text-slate-400" />
                          </button>
                          <button
                            onClick={() => setIsCreateProjectOpen(true)}
                            className="w-full text-left p-3 rounded-lg bg-slate-50 hover:bg-indigo-50/60 transition-colors flex items-center justify-between text-xs font-semibold text-slate-800"
                          >
                            <span>Launch New Project</span>
                            <ChevronRight size={14} className="text-slate-400" />
                          </button>
                          <button
                            onClick={() => setIsCreateTaskOpen(true)}
                            className="w-full text-left p-3 rounded-lg bg-slate-50 hover:bg-indigo-50/60 transition-colors flex items-center justify-between text-xs font-semibold text-slate-800"
                          >
                            <span>Create Global Task</span>
                            <ChevronRight size={14} className="text-slate-400" />
                          </button>
                          <button
                            onClick={() => handleSelectTab("roles")}
                            className="w-full text-left p-3 rounded-lg bg-slate-50 hover:bg-indigo-50/60 transition-colors flex items-center justify-between text-xs font-semibold text-slate-800"
                          >
                            <span>Audit Roles &amp; Permissions</span>
                            <ChevronRight size={14} className="text-slate-400" />
                          </button>
                        </div>
                      </div>
                    </div>

                    <AdminActivityLogs logs={activityLogs.slice(0, 6)} />
                  </div>
                )
              )}

              {/* TAB 2: ANALYTICS (Admin & Manager) */}
              {activeTab === "analytics" && (
                <div className="space-y-6 max-w-7xl mx-auto">
                  <AdminStatsOverview
                    metrics={metrics}
                    invitationStats={
                      isManager
                        ? managerDashboard?.invitationStats || adminOverview?.invitationStats
                        : adminOverview?.invitationStats
                    }
                  />
                  <AdminTaskChart
                    chartData={
                      isManager
                        ? managerDashboard?.taskVelocityChart || adminOverview?.taskVelocityChart
                        : adminOverview?.taskVelocityChart
                    }
                    tasks={adminTasks}
                  />
                  <AdminProjectProgress
                    projects={
                      (isManager
                        ? managerDashboard?.projectProgress
                        : adminOverview?.projectProgress)?.length > 0
                        ? isManager
                          ? managerDashboard.projectProgress
                          : adminOverview.projectProgress
                        : adminProjects
                    }
                    onProjectClick={(id) => navigate(ROUTES.PROJECT_DETAILS(id))}
                  />
                </div>
              )}

              {/* TAB 3: USER MANAGEMENT */}
              {activeTab === "users" && (
                <div className="max-w-7xl mx-auto">
                  <AdminUserManagement
                    users={users}
                    onAddUser={addUser}
                    onUpdateUser={updateUser}
                    onToggleStatus={toggleUserStatus}
                    onRemoveUser={handleRemoveUser}
                    isManager={isManager}
                  />
                </div>
              )}

              {/* TAB 3B: EMPLOYEE INVITATIONS */}
              {activeTab === "invitations" && (
                <div className="max-w-7xl mx-auto space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                    <div>
                      <h2 className="text-xl font-bold text-slate-900 tracking-tight">
                        Employee Invitations &amp; Onboarding
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {isManager
                          ? "Invite organization members, dispatch onboarding links, and manage member invitation statuses."
                          : "Dispatch secure email invitations, monitor delivery statuses, and configure roles."}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setInviteFormData(DEFAULT_INVITE_FORM_DATA);
                        setInviteFormError("");
                        setIsInviteEmployeeModalOpen(true);
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-white text-xs font-bold hover:bg-primary/90 transition-all shadow-xs cursor-pointer self-start sm:self-auto"
                    >
                      <UserPlus size={15} />
                      <span>{isManager ? "Invite Member" : "Invite Employee"}</span>
                    </button>
                  </div>

                  <InvitationTable
                    invitations={invitations}
                    isLoading={invitationsLoading}
                    onResend={resendInvitation}
                    onRevoke={handleRevokeInvitation}
                    onApprove={handleApproveInvitation}
                    actionLoadingId={invitationActionId}
                    readOnly={false}
                    restrictToMemberActions={isManager}
                  />
                </div>
              )}

              {/* TAB 4: ROLES & PERMISSIONS (Admin Only) */}
              {activeTab === "roles" && !isManager && (
                <div className="max-w-7xl mx-auto">
                  <AdminRolesPermissions
                    permissions={permissions}
                    onUpdatePermission={updatePermission}
                  />
                </div>
              )}

              {/* TAB 5: PROJECT MANAGEMENT */}
              {activeTab === "projects" && (
                <div className="max-w-7xl mx-auto">
                  <AdminProjectManagement
                    projects={adminProjects}
                    onDeleteProject={deleteProject}
                    onOpenCreateProject={() => setIsCreateProjectOpen(true)}
                    currentUser={currentUser}
                  />
                </div>
              )}

              {/* TAB 6: TASK MANAGEMENT */}
              {activeTab === "tasks" && (
                <div className="max-w-7xl mx-auto">
                  <AdminTaskManagement
                    tasks={adminTasks}
                    projects={adminProjects}
                    currentUser={currentUser}
                    initialFilter="ALL"
                    onUpdateTask={updateAdminTask}
                    onDeleteTask={deleteTask}
                    onOpenCreateTask={() => setIsCreateTaskOpen(true)}
                    onOpenTaskDetails={(t) => setSelectedTaskForDetails(t)}
                  />
                </div>
              )}

              {/* TAB 6B: TASK LOGS */}
              {activeTab === "task-logs" && (
                <div className="max-w-7xl mx-auto">
                  <AdminTaskLogs projects={adminProjects} />
                </div>
              )}

              {/* TAB 6C: OVERDUE TASKS */}
              {activeTab === "overdue-tasks" && (
                <div className="max-w-7xl mx-auto">
                  <AdminOverdueTasks
                    projects={adminProjects}
                    onOpenTaskDetails={(t) => setSelectedTaskForDetails(t)}
                  />
                </div>
              )}

              {/* TAB 7: ACTIVITY LOGS (Admin Only) */}
              {activeTab === "logs" && !isManager && (
                <div className="max-w-7xl mx-auto">
                  <AdminActivityLogs logs={activityLogs} />
                </div>
              )}

              {/* TAB 8: SETTINGS (Admin Only) */}
              {activeTab === "settings" && !isManager && (
                <div className="max-w-7xl mx-auto">
                  <AdminOrgSettings
                    initialSettings={orgSettings}
                    onSaveSettings={updateOrgSettings}
                    onExportWorkspace={exportWorkspace}
                  />
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Global Modals for Creation & Inspection */}
      <CreateProjectModal
        isOpen={isCreateProjectOpen}
        onClose={() => setIsCreateProjectOpen(false)}
        onSubmit={handleCreateProject}
      />

      <CreateTaskModal
        isOpen={isCreateTaskOpen}
        onClose={() => setIsCreateTaskOpen(false)}
        onSubmit={handleCreateTask}
      />

      <Modal
        isOpen={!!selectedTaskForDetails}
        onClose={() => setSelectedTaskForDetails(null)}
        title="Task Overview"
        maxWidth="max-w-2xl"
      >
        <TaskDetails
          task={selectedTaskForDetails}
          taskId={selectedTaskForDetails?.id}
          onUpdate={(t) => setSelectedTaskForDetails(t)}
        />
      </Modal>

      {/* Invite Employee Modal */}
      <AdminUserFormModal
        isOpen={isInviteEmployeeModalOpen}
        onClose={() => setIsInviteEmployeeModalOpen(false)}
        formData={inviteFormData}
        onFieldChange={handleInviteFieldChange}
        onSubmit={handleInviteSubmit}
        formError={inviteFormError}
        title={isManager ? "Invite Organization Member" : undefined}
        submitLabel={isManager ? "Invite Member" : "Invite Employee"}
        loading={isInviteSubmitting}
        allowRoleSelection={!isManager}
      />
    </div>
  );
};

export default AdminDashboardPage;
