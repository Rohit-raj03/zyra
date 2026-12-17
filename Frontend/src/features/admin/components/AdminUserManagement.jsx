import React, { useState, useMemo } from 'react';
import { UserPlus } from 'lucide-react';
import { AdminUserFilters } from './AdminUserFilters.jsx';
import { AdminUserTable } from './AdminUserTable.jsx';
import { AdminUserFormModal } from './AdminUserFormModal.jsx';
import { AdminUserDetailsModal } from './AdminUserDetailsModal.jsx';
import { AdminConfirmationModal } from './AdminConfirmationModal.jsx';
import { DEPARTMENT_OPTIONS, getJobTitles } from '../constants/departments.js';
import { validateUserInvitationForm } from '../utils/userFormValidation.js';

const DEPARTMENTS_FILTER_LIST = [
  { value: 'All Departments', label: 'All Departments' },
  ...DEPARTMENT_OPTIONS,
];

const ROLES_LIST = ['All Roles', 'Admin', 'Manager', 'Member'];
const MANAGER_ROLES_LIST = ['All Roles', 'Manager', 'Member'];

const DEFAULT_FORM_DATA = {
  name: '',
  username: '',
  email: '',
  role: 'Member',
  department: 'engineering',
  jobTitle: 'Frontend Developer',
  responsibility: '',
};

/**
 * Feature Component: AdminUserManagement
 * Layer: features/admin/components/
 * Responsibility: Coordinator for organization member management, delegating to focused subcomponents:
 * - AdminUserFilters: Multi-parameter search toolbar, role dropdown, team dropdown, and status pills
 * - AdminUserTable: Responsive user management data table with row actions and pagination
 * - AdminUserFormModal: Modal dialog for adding or editing an organization member
 * - AdminUserDetailsModal: Modal dialog presenting comprehensive profile details for a selected member
 * - AdminConfirmationModal: Destructive action safeguards for activation, deactivation, and deletion
 */
export const AdminUserManagement = ({
  users = [],
  onAddUser,
  onUpdateUser,
  onToggleStatus,
  onRemoveUser,
  isManager = false,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('All Roles');
  const [teamFilter, setTeamFilter] = useState('All Departments');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 6;

  // Modal states
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [viewingUser, setViewingUser] = useState(null);

  // Form state
  const [formData, setFormData] = useState(DEFAULT_FORM_DATA);
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Confirmation modal state
  const [confirmModal, setConfirmModal] = useState({
    isOpen: false,
    title: '',
    message: '',
    confirmLabel: '',
    confirmVariant: 'danger',
    onConfirm: () => {},
  });

  // Filtered & Paginated Users
  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.jobTitle?.toLowerCase().includes(q);

      const matchesRole = roleFilter === 'All Roles' || u.role === roleFilter;
      const matchesTeam =
        teamFilter === 'All Departments' ||
        (u.department || '').toLowerCase() === teamFilter.toLowerCase();
      const matchesStatus =
        statusFilter === 'ALL' ||
        (statusFilter === 'ACTIVE' && u.status === 'active') ||
        (statusFilter === 'PENDING' && u.status === 'pending') ||
        (statusFilter === 'REVOKED' && u.status === 'revoked') ||
        (statusFilter === 'INACTIVE' &&
          u.status !== 'revoked' &&
          (u.status === 'inactive' || !u.isActive));

      return matchesSearch && matchesRole && matchesTeam && matchesStatus;
    });
  }, [users, searchQuery, roleFilter, teamFilter, statusFilter]);

  const totalPages = Math.ceil(filteredUsers.length / pageSize) || 1;
  const paginatedUsers = filteredUsers.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  const openAddModal = () => {
    setFormData(DEFAULT_FORM_DATA);
    setFormError('');
    setIsAddModalOpen(true);
  };

  const openEditModal = (user) => {
    setEditingUser(user);
    const dept = user.department || 'engineering';
    const titles = getJobTitles(dept);
    const jobTitle = user.jobTitle || (titles[0] ? titles[0].label : '');
    setFormData({
      name: user.name || '',
      username: user.username || '',
      email: user.email || '',
      role: user.role === 'Admin' ? 'Admin' : user.role === 'Manager' || user.role === 'Project Manager' ? 'Manager' : 'Member',
      department: dept,
      jobTitle,
      responsibility: user.responsibility || '',
      phone: user.phone || '',
      location: user.location || 'Remote',
    });
    setFormError('');
  };

  const handleFieldChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleSaveForm = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    const validationError = validateUserInvitationForm({
      formData,
      existingUsers: users,
      editingUser,
    });
    if (validationError) {
      setFormError(validationError);
      return;
    }

    setFormError('');
    setIsSubmitting(true);
    try {
      if (editingUser) {
        await onUpdateUser(editingUser.id, formData);
        setEditingUser(null);
      } else {
        await onAddUser(formData);
        setIsAddModalOpen(false);
      }
    } catch (err) {
      setFormError(err?.message || err?.response?.data?.message || 'Operation failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  const promptDeactivate = (user) => {
    const isPending = user.status === 'pending';
    const isActivating = user.status === 'inactive' || isPending;
    setConfirmModal({
      isOpen: true,
      title: isPending
        ? `Approve & Activate ${user.name}?`
        : isActivating
        ? `Activate ${user.name}?`
        : `Deactivate ${user.name}?`,
      message: isPending
        ? `This will approve ${user.name}'s account and grant full workspace access. An activation email with login instructions will be sent automatically.`
        : isActivating
        ? `This user will regain access to their projects, tasks, and system permissions.`
        : `This user will be suspended immediately and cannot log into ZYRA until reactivated.`,
      confirmLabel: isPending
        ? 'Approve & Activate'
        : isActivating
        ? 'Activate Account'
        : 'Deactivate User',
      confirmVariant: isActivating ? 'warning' : 'danger',
      onConfirm: () => onToggleStatus(user.id),
    });
  };

  const promptDelete = (user) => {
    setConfirmModal({
      isOpen: true,
      title: `Delete ${user.name} permanently?`,
      message: `Are you sure you want to delete this user? All their direct permissions will be revoked. This action cannot be undone.`,
      confirmLabel: 'Delete User Permanently',
      confirmVariant: 'danger',
      onConfirm: () => onRemoveUser(user.id),
    });
  };

  return (
    <div className="space-y-6">
      {/* 1. Controls Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">User Management</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Manage organization members, assign roles, and configure system access.
          </p>
        </div>

        {!isManager && (
          <button
            onClick={openAddModal}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-primary hover:bg-primary-hover active:scale-98 text-white text-xs font-bold shadow-md shadow-indigo-100 transition-all self-start sm:self-auto cursor-pointer"
          >
            <UserPlus size={15} />
            <span>Add Member</span>
          </button>
        )}
      </div>

      {/* 2. Filter & Search Toolbar */}
      <AdminUserFilters
        searchQuery={searchQuery}
        onSearchChange={(val) => {
          setSearchQuery(val);
          setCurrentPage(1);
        }}
        roleFilter={roleFilter}
        onRoleChange={(val) => {
          setRoleFilter(val);
          setCurrentPage(1);
        }}
        rolesList={isManager ? MANAGER_ROLES_LIST : ROLES_LIST}
        teamFilter={teamFilter}
        onTeamChange={(val) => {
          setTeamFilter(val);
          setCurrentPage(1);
        }}
        teamsList={DEPARTMENTS_FILTER_LIST}
        statusFilter={statusFilter}
        onStatusChange={(val) => {
          setStatusFilter(val);
          setCurrentPage(1);
        }}
        totalFilteredUsers={filteredUsers.length}
      />

      {/* 3. User Data Table */}
      <AdminUserTable
        users={paginatedUsers}
        totalUsers={filteredUsers.length}
        currentPage={currentPage}
        totalPages={totalPages}
        onPageChange={setCurrentPage}
        onViewUser={setViewingUser}
        onEditUser={openEditModal}
        onToggleStatus={promptDeactivate}
        onDeleteUser={promptDelete}
        isManager={isManager}
      />

      {/* 4. Add / Edit User Modal */}
      <AdminUserFormModal
        isOpen={isAddModalOpen || !!editingUser}
        onClose={() => {
          setIsAddModalOpen(false);
          setEditingUser(null);
        }}
        editingUser={editingUser}
        formData={formData}
        onFieldChange={handleFieldChange}
        onSubmit={handleSaveForm}
        formError={formError}
        title={editingUser ? "Edit User Information" : "Add Member"}
        submitLabel={editingUser ? "Save Changes" : "Invite Member"}
        loading={isSubmitting}
        allowRoleSelection={!isManager}
      />

      {/* 5. View User Profile Modal */}
      <AdminUserDetailsModal
        user={viewingUser}
        onClose={() => setViewingUser(null)}
      />

      {/* 6. Destructive Confirmation Modal */}
      <AdminConfirmationModal
        isOpen={confirmModal.isOpen}
        title={confirmModal.title}
        message={confirmModal.message}
        confirmLabel={confirmModal.confirmLabel}
        confirmVariant={confirmModal.confirmVariant}
        onConfirm={confirmModal.onConfirm}
        onClose={() => setConfirmModal((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
};

export default AdminUserManagement;
