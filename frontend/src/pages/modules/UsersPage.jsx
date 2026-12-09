import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Edit2, Plus, Search, UserCheck, UserX, Users } from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import Modal from '../../components/common/Modal';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import StatusBadge from '../../components/common/StatusBadge';
import { EmptyState, ErrorState, LoadingState } from '../../components/common/StateViews';
import { formatDate, getErrorMessage } from '../../utils/format';

const createUserSchema = z.object({
  full_name: z.string().min(2, 'Full name is required'),
  email: z.string().email('Valid email is required'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  role: z.enum(['supervisor', 'intern']),
  department: z.string().optional(),
  phone: z.string().optional(),
  supervisor_id: z.string().optional(),
  internship_title: z.string().optional(),
  internship_start_date: z.string().optional(),
  internship_end_date: z.string().optional(),
});

const editUserSchema = z.object({
  full_name: z.string().min(2, 'Full name is required'),
  department: z.string().optional(),
  phone: z.string().optional(),
  bio: z.string().optional(),
});

export default function UsersPage() {
  const { user: currentUser } = useAuth();
  const isAdmin = currentUser?.role === 'admin';
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [statusTarget, setStatusTarget] = useState(null);
  const [formError, setFormError] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['users', { search, roleFilter, statusFilter, page }],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), page_size: '15' });
      if (search.trim()) params.set('search', search.trim());
      if (roleFilter) params.set('role', roleFilter);
      if (statusFilter !== '') params.set('is_active', statusFilter);
      return (await api.get(`/users?${params.toString()}`)).data;
    },
  });

  const { data: supervisorsData } = useQuery({
    queryKey: ['users', 'supervisors-dropdown'],
    queryFn: async () => (await api.get('/users?role=supervisor&is_active=true&page_size=100')).data,
    enabled: isAdmin,
  });

  const createForm = useForm({
    resolver: zodResolver(createUserSchema),
    defaultValues: {
      full_name: '',
      email: '',
      password: '',
      role: 'intern',
      department: 'Engineering',
      phone: '',
      supervisor_id: '',
      internship_title: 'Software Engineering Intern',
      internship_start_date: '',
      internship_end_date: '',
    },
  });

  const editForm = useForm({
    resolver: zodResolver(editUserSchema),
    values: {
      full_name: editingUser?.full_name || '',
      department: editingUser?.department || '',
      phone: editingUser?.phone || '',
      bio: editingUser?.bio || '',
    },
  });

  const watchRole = createForm.watch('role');

  const createMutation = useMutation({
    mutationFn: async (values) => {
      const payload = {
        full_name: values.full_name,
        email: values.email,
        password: values.password,
        role: values.role,
        department: values.department || null,
        phone: values.phone || null,
      };
      if (
        values.role === 'intern' &&
        values.supervisor_id &&
        values.internship_start_date &&
        values.internship_end_date
      ) {
        payload.supervisor_id = values.supervisor_id;
        payload.internship_title = values.internship_title || 'Software Engineering Intern';
        payload.internship_start_date = values.internship_start_date;
        payload.internship_end_date = values.internship_end_date;
      }
      return (await api.post('/users', payload)).data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['internships'] });
      setCreateOpen(false);
      createForm.reset();
      setFormError('');
    },
    onError: (err) => setFormError(getErrorMessage(err)),
  });

  const editMutation = useMutation({
    mutationFn: async (values) => (await api.patch(`/users/${editingUser.id}`, values)).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      setEditingUser(null);
      setFormError('');
    },
    onError: (err) => setFormError(getErrorMessage(err)),
  });

  const statusMutation = useMutation({
    mutationFn: async ({ id, is_active }) =>
      (await api.patch(`/users/${id}/status`, { is_active })).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      setStatusTarget(null);
    },
  });

  const users = data?.items || [];
  const totalPages = data?.total_pages || 1;
  const supervisors = supervisorsData?.items || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#F4F7F4]">
            {isAdmin ? 'User Management' : 'Assigned Interns'}
          </h1>
          <p className="mt-1 text-sm text-[#9BA39A]">
            {isAdmin
              ? 'Create supervisor and intern accounts, manage departments, and control access.'
              : 'Interns currently assigned to your supervision.'}
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={() => {
              setFormError('');
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#E35252] px-4 py-2 text-sm font-semibold text-white hover:bg-[#C93D3D]"
          >
            <Plus className="h-4 w-4" />
            Add User
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#252A24] bg-[#191C19] p-4">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#6E776D]" />
          <input
            type="text"
            placeholder="Search by name or email..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-lg border border-[#2F362E] py-2 pl-9 pr-3 text-sm focus:border-[#EC5F4A] focus:outline-none"
          />
        </div>
        {isAdmin && (
          <>
            <select
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-[#2F362E] bg-[#191C19] px-3 py-2 text-sm focus:border-[#EC5F4A] focus:outline-none"
            >
              <option value="">All Roles</option>
              <option value="admin">Admin</option>
              <option value="supervisor">Supervisor</option>
              <option value="intern">Intern</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-[#2F362E] bg-[#191C19] px-3 py-2 text-sm focus:border-[#EC5F4A] focus:outline-none"
            >
              <option value="">All Statuses</option>
              <option value="true">Active</option>
              <option value="false">Inactive</option>
            </select>
          </>
        )}
      </div>

      {isLoading ? (
        <LoadingState label="Loading users..." />
      ) : isError ? (
        <ErrorState onRetry={refetch} />
      ) : users.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No users found"
          description="Adjust your filters or add a new intern or supervisor account."
        />
      ) : (
        <div className="rounded-xl border border-[#252A24] bg-[#191C19] shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#141714] border-b border-[#252A24] text-xs uppercase text-[#8F998E]">
                <tr>
                  <th className="px-4 py-3 font-medium">Name &amp; Email</th>
                  <th className="px-4 py-3 font-medium">Role</th>
                  <th className="px-4 py-3 font-medium">Department</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Joined</th>
                  {isAdmin && <th className="px-4 py-3 font-medium text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#252A24]">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-[#252A24]/50">
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#F4F7F4]">{u.full_name}</p>
                      <p className="text-xs text-[#8F998E]">{u.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={u.role} />
                    </td>
                    <td className="px-4 py-3 text-[#9BA39A]">{u.department || '—'}</td>
                    <td className="px-4 py-3">
                      <StatusBadge value={u.is_active ? 'active' : 'inactive'} />
                    </td>
                    <td className="px-4 py-3 text-[#8F998E] text-xs">{formatDate(u.created_at)}</td>
                    {isAdmin && (
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setFormError('');
                              setEditingUser(u);
                            }}
                            className="rounded-lg p-1.5 text-[#8F998E] hover:bg-[#252A24] hover:text-[#E5EAE4]"
                            title="Edit user"
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>
                          {u.id !== currentUser.id && (
                            <button
                              type="button"
                              onClick={() => setStatusTarget(u)}
                              className={`rounded-lg p-1.5 ${
                                u.is_active
                                  ? 'text-rose-400 hover:bg-rose-950/50'
                                  : 'text-[#B5E853] hover:bg-[#252A24]'
                              }`}
                              title={u.is_active ? 'Deactivate account' : 'Activate account'}
                            >
                              {u.is_active ? (
                                <UserX className="h-4 w-4" />
                              ) : (
                                <UserCheck className="h-4 w-4" />
                              )}
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-[#252A24] px-4 py-3 text-xs text-[#9BA39A]">
              <span>
                Page {page} of {totalPages}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="rounded border border-[#2F362E] px-2.5 py-1 disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded border border-[#2F362E] px-2.5 py-1 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Create User Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Workspace User"
        subtitle="Provision a new supervisor or intern account"
      >
        {formError && (
          <p className="mb-3 rounded-lg bg-rose-950/40 px-3 py-2 text-xs text-rose-200 border border-rose-500/40">
            {formError}
          </p>
        )}
        <form
          onSubmit={createForm.handleSubmit((v) => createMutation.mutate(v))}
          className="space-y-3.5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#D2D8D1]">Role</label>
              <select
                {...createForm.register('role')}
                className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
              >
                <option value="intern">Intern</option>
                <option value="supervisor">Supervisor</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#D2D8D1]">Department</label>
              <input
                type="text"
                {...createForm.register('department')}
                className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#D2D8D1]">Full Name</label>
            <input
              type="text"
              {...createForm.register('full_name')}
              className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
            />
            {createForm.formState.errors.full_name && (
              <p className="mt-1 text-xs text-rose-400">
                {createForm.formState.errors.full_name.message}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-[#D2D8D1]">Email</label>
            <input
              type="email"
              {...createForm.register('email')}
              className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
            />
            {createForm.formState.errors.email && (
              <p className="mt-1 text-xs text-rose-400">
                {createForm.formState.errors.email.message}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-[#D2D8D1]">Initial Password</label>
            <input
              type="password"
              {...createForm.register('password')}
              className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
            />
            {createForm.formState.errors.password && (
              <p className="mt-1 text-xs text-rose-400">
                {createForm.formState.errors.password.message}
              </p>
            )}
          </div>

          {watchRole === 'intern' && (
            <div className="rounded-lg border border-[#252A24] bg-[#101110]/70 p-3 space-y-3">
              <p className="text-xs font-semibold text-[#D2D8D1]">
                Optional: Create Initial Internship Record
              </p>
              <div>
                <label className="block text-xs font-medium text-[#D2D8D1]">
                  Assign Supervisor
                </label>
                <select
                  {...createForm.register('supervisor_id')}
                  className="mt-1 w-full rounded-lg border border-[#2F362E] bg-[#191C19] px-3 py-2 text-sm"
                >
                  <option value="">Select later</option>
                  {supervisors.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.full_name} ({s.department || 'General'})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#D2D8D1]">
                  Internship Title
                </label>
                <input
                  type="text"
                  {...createForm.register('internship_title')}
                  className="mt-1 w-full rounded-lg border border-[#2F362E] bg-[#191C19] px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#D2D8D1]">Start Date</label>
                  <input
                    type="date"
                    {...createForm.register('internship_start_date')}
                    className="mt-1 w-full rounded-lg border border-[#2F362E] bg-[#191C19] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#D2D8D1]">End Date</label>
                  <input
                    type="date"
                    {...createForm.register('internship_end_date')}
                    className="mt-1 w-full rounded-lg border border-[#2F362E] bg-[#191C19] px-3 py-2 text-sm"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-lg border border-[#2F362E] px-3.5 py-2 text-sm font-medium text-[#D2D8D1]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="rounded-lg bg-[#E35252] px-4 py-2 text-sm font-semibold text-white hover:bg-[#C93D3D] disabled:opacity-60"
            >
              {createMutation.isPending ? 'Creating...' : 'Create User'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit User Modal */}
      <Modal
        open={Boolean(editingUser)}
        onClose={() => setEditingUser(null)}
        title="Edit User Details"
      >
        {formError && (
          <p className="mb-3 rounded-lg bg-rose-950/40 px-3 py-2 text-xs text-rose-200">{formError}</p>
        )}
        <form
          onSubmit={editForm.handleSubmit((v) => editMutation.mutate(v))}
          className="space-y-3.5"
        >
          <div>
            <label className="block text-xs font-medium text-[#D2D8D1]">Full Name</label>
            <input
              type="text"
              {...editForm.register('full_name')}
              className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#D2D8D1]">Department</label>
            <input
              type="text"
              {...editForm.register('department')}
              className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#D2D8D1]">Phone</label>
            <input
              type="text"
              {...editForm.register('phone')}
              className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#D2D8D1]">Bio</label>
            <textarea
              rows={2}
              {...editForm.register('bio')}
              className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditingUser(null)}
              className="rounded-lg border border-[#2F362E] px-3.5 py-2 text-sm font-medium text-[#D2D8D1]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={editMutation.isPending}
              className="rounded-lg bg-[#E35252] px-4 py-2 text-sm font-semibold text-white hover:bg-[#C93D3D]"
            >
              {editMutation.isPending ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        title={statusTarget?.is_active ? 'Deactivate Account' : 'Activate Account'}
        message={`Are you sure you want to ${
          statusTarget?.is_active ? 'deactivate' : 'activate'
        } ${statusTarget?.full_name}? Historical worklogs and attendance will be preserved.`}
        confirmLabel={statusTarget?.is_active ? 'Deactivate' : 'Activate'}
        variant={statusTarget?.is_active ? 'danger' : 'primary'}
        loading={statusMutation.isPending}
        onConfirm={() =>
          statusMutation.mutate({ id: statusTarget.id, is_active: !statusTarget.is_active })
        }
      />
    </div>
  );
}
