import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Edit2, FolderKanban, Plus, Search, UserMinus, UserPlus, Users } from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import Modal from '../../components/common/Modal';
import StatusBadge from '../../components/common/StatusBadge';
import { EmptyState, ErrorState, LoadingState } from '../../components/common/StateViews';
import { formatDate, getErrorMessage } from '../../utils/format';

const projectSchema = z.object({
  name: z.string().min(2, 'Project name is required'),
  description: z.string().min(5, 'Description must be at least 5 characters'),
  start_date: z.string().optional(),
  end_date: z.string().optional(),
  status: z.enum(['active', 'on_hold', 'completed', 'archived']).default('active'),
});

export default function ProjectsPage() {
  const { user } = useAuth();
  const canManage = user?.role === 'admin' || user?.role === 'supervisor';
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [memberProject, setMemberProject] = useState(null);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['projects', { search, statusFilter }],
    queryFn: async () => {
      const params = new URLSearchParams({ page_size: '50' });
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter) params.set('status_filter', statusFilter);
      return (await api.get(`/projects?${params.toString()}`)).data;
    },
  });

  const { data: usersData } = useQuery({
    queryKey: ['users', 'for-projects'],
    queryFn: async () => (await api.get('/users?is_active=true&page_size=100')).data,
    enabled: canManage,
  });

  const form = useForm({
    resolver: zodResolver(projectSchema),
    values: editing
      ? {
          name: editing.name,
          description: editing.description,
          start_date: editing.start_date || '',
          end_date: editing.end_date || '',
          status: editing.status,
        }
      : {
          name: '',
          description: '',
          start_date: '',
          end_date: '',
          status: 'active',
        },
  });

  const saveMutation = useMutation({
    mutationFn: async (values) => {
      const payload = {
        ...values,
        start_date: values.start_date || null,
        end_date: values.end_date || null,
      };
      if (editing) {
        return (await api.patch(`/projects/${editing.id}`, payload)).data;
      }
      return (await api.post('/projects', payload)).data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      setModalOpen(false);
      setEditing(null);
      setErrorMsg('');
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const addMemberMutation = useMutation({
    mutationFn: async ({ projectId, userId }) =>
      (await api.post(`/projects/${projectId}/members`, { user_id: userId })).data,
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      setMemberProject(updated);
      setSelectedUserId('');
      setErrorMsg('');
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const removeMemberMutation = useMutation({
    mutationFn: async ({ projectId, userId }) =>
      (await api.delete(`/projects/${projectId}/members/${userId}`)).data,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['projects'] });
      const fresh = (await api.get(`/projects/${memberProject.id}`)).data;
      setMemberProject(fresh);
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const projects = data?.items || [];
  const availableUsers = usersData?.items || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#F4F7F4]">Projects</h1>
          <p className="mt-1 text-sm text-[#9BA39A]">
            Track project milestones, team membership, and task completion progress.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setErrorMsg('');
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#E35252] px-4 py-2 text-sm font-semibold text-white hover:bg-[#C93D3D]"
          >
            <Plus className="h-4 w-4" />
            New Project
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#252A24] bg-[#191C19] p-4">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#6E776D]" />
          <input
            type="text"
            placeholder="Search projects..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-lg border border-[#2F362E] py-2 pl-9 pr-3 text-sm focus:border-[#EC5F4A] focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-[#2F362E] bg-[#191C19] px-3 py-2 text-sm"
        >
          <option value="">All Statuses</option>
          <option value="active">Active</option>
          <option value="on_hold">On Hold</option>
          <option value="completed">Completed</option>
          <option value="archived">Archived</option>
        </select>
      </div>

      {isLoading ? (
        <LoadingState label="Loading projects..." />
      ) : isError ? (
        <ErrorState onRetry={refetch} />
      ) : projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects found"
          description={
            canManage
              ? 'Create a project and assign interns and supervisors to get started.'
              : 'You have not been added to any projects yet.'
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {projects.map((p) => (
            <div
              key={p.id}
              className="flex flex-col justify-between rounded-xl border border-[#252A24] bg-[#191C19] p-5 shadow-2xs"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-base font-semibold text-[#F4F7F4]">{p.name}</h2>
                  <StatusBadge value={p.status} />
                </div>
                <p className="mt-2 text-sm text-[#9BA39A] line-clamp-3">{p.description}</p>

                <div className="mt-4">
                  <div className="flex items-center justify-between text-xs text-[#9BA39A] mb-1.5">
                    <span>
                      Tasks: {p.completed_tasks}/{p.total_tasks}
                    </span>
                    <span className="font-semibold text-[#F4F7F4]">{p.progress_percent}%</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[#252A24] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#E35252] transition-all"
                      style={{ width: `${p.progress_percent}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-[#252A24] flex items-center justify-between text-xs text-[#8F998E]">
                <div className="flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5" />
                  <span>{p.members.length} members</span>
                  {(p.start_date || p.end_date) && (
                    <span>• {formatDate(p.end_date || p.start_date)}</span>
                  )}
                </div>
                {canManage && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg('');
                        setMemberProject(p);
                      }}
                      className="rounded-lg px-2 py-1 font-medium text-[#C93D3D] hover:bg-[#FB7B52]/25"
                    >
                      Members
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(p);
                        setErrorMsg('');
                        setModalOpen(true);
                      }}
                      className="rounded-lg p-1.5 text-[#8F998E] hover:bg-[#252A24]"
                      title="Edit project"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Project Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Project' : 'Create Project'}
      >
        {errorMsg && (
          <p className="mb-3 rounded-lg bg-rose-950/40 px-3 py-2 text-xs text-rose-200 border border-rose-500/40">
            {errorMsg}
          </p>
        )}
        <form onSubmit={form.handleSubmit((v) => saveMutation.mutate(v))} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-[#D2D8D1]">Project Name</label>
            <input
              type="text"
              {...form.register('name')}
              className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
            />
            {form.formState.errors.name && (
              <p className="mt-1 text-xs text-rose-400">{form.formState.errors.name.message}</p>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-[#D2D8D1]">Description</label>
            <textarea
              rows={3}
              {...form.register('description')}
              className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
            />
            {form.formState.errors.description && (
              <p className="mt-1 text-xs text-rose-400">
                {form.formState.errors.description.message}
              </p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#D2D8D1]">Start Date</label>
              <input
                type="date"
                {...form.register('start_date')}
                className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#D2D8D1]">End Date</label>
              <input
                type="date"
                {...form.register('end_date')}
                className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#D2D8D1]">Status</label>
            <select
              {...form.register('status')}
              className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
            >
              <option value="active">Active</option>
              <option value="on_hold">On Hold</option>
              <option value="completed">Completed</option>
              <option value="archived">Archived</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-[#2F362E] px-3.5 py-2 text-sm font-medium text-[#D2D8D1]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saveMutation.isPending}
              className="rounded-lg bg-[#E35252] px-4 py-2 text-sm font-semibold text-white hover:bg-[#C93D3D]"
            >
              {saveMutation.isPending ? 'Saving...' : editing ? 'Save Changes' : 'Create Project'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Manage Members Modal */}
      <Modal
        open={Boolean(memberProject)}
        onClose={() => setMemberProject(null)}
        title={`Project Members — ${memberProject?.name || ''}`}
      >
        {errorMsg && (
          <p className="mb-3 rounded-lg bg-rose-950/40 px-3 py-2 text-xs text-rose-200 border border-rose-500/40">
            {errorMsg}
          </p>
        )}
        <div className="flex gap-2 mb-4">
          <select
            value={selectedUserId}
            onChange={(e) => setSelectedUserId(e.target.value)}
            className="flex-1 rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
          >
            <option value="">Select user to add...</option>
            {availableUsers
              .filter(
                (u) => !memberProject?.members?.some((m) => m.user_id === u.id)
              )
              .map((u) => (
                <option key={u.id} value={u.id}>
                  {u.full_name} ({u.role})
                </option>
              ))}
          </select>
          <button
            type="button"
            disabled={!selectedUserId || addMemberMutation.isPending}
            onClick={() =>
              addMemberMutation.mutate({
                projectId: memberProject.id,
                userId: selectedUserId,
              })
            }
            className="inline-flex items-center gap-1 rounded-lg bg-[#E35252] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#C93D3D] disabled:opacity-50"
          >
            <UserPlus className="h-4 w-4" />
            Add
          </button>
        </div>

        <div className="divide-y divide-[#252A24]">
          {memberProject?.members?.length === 0 ? (
            <p className="py-6 text-center text-sm text-[#8F998E]">No members assigned yet.</p>
          ) : (
            memberProject?.members?.map((m) => (
              <div key={m.id} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-medium text-[#F4F7F4]">{m.full_name}</p>
                  <p className="text-xs text-[#8F998E]">{m.email}</p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge value={m.role} />
                  <button
                    type="button"
                    onClick={() =>
                      removeMemberMutation.mutate({
                        projectId: memberProject.id,
                        userId: m.user_id,
                      })
                    }
                    className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-950/50"
                    title="Remove member"
                  >
                    <UserMinus className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </Modal>
    </div>
  );
}
