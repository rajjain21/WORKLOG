import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CheckSquare, Edit2, MessageSquare, Plus, Search } from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import Modal from '../../components/common/Modal';
import StatusBadge from '../../components/common/StatusBadge';
import { EmptyState, ErrorState, LoadingState } from '../../components/common/StateViews';
import { formatDate, formatDateTime, getErrorMessage } from '../../utils/format';

const taskSchema = z.object({
  project_id: z.string().min(1, 'Select a project'),
  title: z.string().min(2, 'Task title is required'),
  description: z.string().optional(),
  assigned_to: z.string().min(1, 'Select an intern'),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium'),
  status: z.enum(['todo', 'in_progress', 'blocked', 'in_review', 'completed']).default('todo'),
  start_date: z.string().optional(),
  due_date: z.string().optional(),
});

export default function TasksPage() {
  const { user } = useAuth();
  const canCreate = user?.role === 'admin' || user?.role === 'supervisor';
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [detailTask, setDetailTask] = useState(null);
  const [commentText, setCommentText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['tasks', { search, projectFilter, statusFilter, priorityFilter }],
    queryFn: async () => {
      const params = new URLSearchParams({ page_size: '50' });
      if (search.trim()) params.set('search', search.trim());
      if (projectFilter) params.set('project_id', projectFilter);
      if (statusFilter) params.set('status_filter', statusFilter);
      if (priorityFilter) params.set('priority', priorityFilter);
      return (await api.get(`/tasks?${params.toString()}`)).data;
    },
  });

  const { data: projectsData } = useQuery({
    queryKey: ['projects', 'dropdown'],
    queryFn: async () => (await api.get('/projects?page_size=100')).data,
  });

  const { data: internsData } = useQuery({
    queryKey: ['users', 'interns-for-tasks'],
    queryFn: async () => (await api.get('/users?role=intern&is_active=true&page_size=100')).data,
    enabled: canCreate,
  });

  const form = useForm({
    resolver: zodResolver(taskSchema),
    values: editingTask
      ? {
          project_id: editingTask.project_id,
          title: editingTask.title,
          description: editingTask.description || '',
          assigned_to: editingTask.assigned_to,
          priority: editingTask.priority,
          status: editingTask.status,
          start_date: editingTask.start_date || '',
          due_date: editingTask.due_date || '',
        }
      : {
          project_id: '',
          title: '',
          description: '',
          assigned_to: '',
          priority: 'medium',
          status: 'todo',
          start_date: '',
          due_date: '',
        },
  });

  const saveMutation = useMutation({
    mutationFn: async (values) => {
      const payload = {
        ...values,
        start_date: values.start_date || null,
        due_date: values.due_date || null,
      };
      if (editingTask) {
        const { project_id, ...updatePayload } = payload;
        return (await api.patch(`/tasks/${editingTask.id}`, updatePayload)).data;
      }
      return (await api.post('/tasks', payload)).data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setModalOpen(false);
      setEditingTask(null);
      form.reset();
      setErrorMsg('');
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const statusMutation = useMutation({
    mutationFn: async ({ taskId, status }) =>
      (await api.patch(`/tasks/${taskId}/status`, { status })).data,
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      if (detailTask?.id === updated.id) setDetailTask(updated);
    },
  });

  const commentMutation = useMutation({
    mutationFn: async ({ taskId, content }) =>
      (await api.post(`/tasks/${taskId}/comments`, { content })).data,
    onSuccess: async () => {
      setCommentText('');
      const refreshed = (await api.get(`/tasks/${detailTask.id}`)).data;
      setDetailTask(refreshed);
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
    },
  });

  const tasks = data?.items || [];
  const projects = projectsData?.items || [];
  const interns = internsData?.items || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#F4F7F4]">Task Management</h1>
          <p className="mt-1 text-sm text-[#9BA39A]">
            Track assigned deliverables, priorities, deadlines, and task comments.
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={() => {
              setEditingTask(null);
              setErrorMsg('');
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#E35252] px-4 py-2 text-sm font-semibold text-white hover:bg-[#C93D3D]"
          >
            <Plus className="h-4 w-4" />
            Create Task
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#252A24] bg-[#191C19] p-4">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#6E776D]" />
          <input
            type="text"
            placeholder="Search tasks..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-lg border border-[#2F362E] py-2 pl-9 pr-3 text-sm focus:border-[#EC5F4A] focus:outline-none"
          />
        </div>
        <select
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value)}
          className="rounded-lg border border-[#2F362E] bg-[#191C19] px-3 py-2 text-sm"
        >
          <option value="">All Projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-[#2F362E] bg-[#191C19] px-3 py-2 text-sm"
        >
          <option value="">All Statuses</option>
          <option value="todo">To Do</option>
          <option value="in_progress">In Progress</option>
          <option value="blocked">Blocked</option>
          <option value="in_review">In Review</option>
          <option value="completed">Completed</option>
        </select>
        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="rounded-lg border border-[#2F362E] bg-[#191C19] px-3 py-2 text-sm"
        >
          <option value="">All Priorities</option>
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
          <option value="urgent">Urgent</option>
        </select>
      </div>

      {isLoading ? (
        <LoadingState label="Loading tasks..." />
      ) : isError ? (
        <ErrorState onRetry={refetch} />
      ) : tasks.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title="No tasks found"
          description="Tasks assigned to projects will appear here."
        />
      ) : (
        <div className="rounded-xl border border-[#252A24] bg-[#191C19] shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#141714] border-b border-[#252A24] text-xs uppercase text-[#8F998E]">
                <tr>
                  <th className="px-4 py-3 font-medium">Task</th>
                  <th className="px-4 py-3 font-medium">Project</th>
                  <th className="px-4 py-3 font-medium">Assignee</th>
                  <th className="px-4 py-3 font-medium">Priority</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Due Date</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#252A24]">
                {tasks.map((t) => (
                  <tr key={t.id} className="hover:bg-[#252A24]/50">
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#F4F7F4]">{t.title}</p>
                      {t.is_overdue && (
                        <span className="text-[11px] font-semibold text-rose-400">Overdue</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-[#9BA39A]">{t.project_name || '—'}</td>
                    <td className="px-4 py-3 text-[#D2D8D1]">{t.assignee_name || '—'}</td>
                    <td className="px-4 py-3">
                      <StatusBadge value={t.priority} />
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={t.status}
                        aria-label={`Status for ${t.title}`}
                        onChange={(e) =>
                          statusMutation.mutate({ taskId: t.id, status: e.target.value })
                        }
                        className="rounded-md border border-[#252A24] bg-[#191C19] px-2 py-1 text-xs font-medium text-[#D2D8D1]"
                      >
                        <option value="todo">To Do</option>
                        <option value="in_progress">In Progress</option>
                        <option value="blocked">Blocked</option>
                        <option value="in_review">In Review</option>
                        <option value="completed">Completed</option>
                      </select>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#9BA39A]">{formatDate(t.due_date)}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        {canCreate && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTask(t);
                              setErrorMsg('');
                              setModalOpen(true);
                            }}
                            aria-label={`Edit ${t.title}`}
                            className="rounded-lg p-1.5 text-[#8F998E] hover:bg-[#252A24] hover:text-[#E5EAE4]"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDetailTask(t)}
                          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-[#C93D3D] hover:bg-[#FB7B52]/25"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                          {t.comments?.length || 0}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create / Edit Task Modal */}
      <Modal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingTask(null);
        }}
        title={editingTask ? 'Edit Task' : 'Create & Assign Task'}
      >
        {errorMsg && (
          <p className="mb-3 rounded-lg bg-rose-950/40 px-3 py-2 text-xs text-rose-200 border border-rose-500/40">
            {errorMsg}
          </p>
        )}
        <form onSubmit={form.handleSubmit((v) => saveMutation.mutate(v))} className="space-y-3.5">
          {!editingTask && (
            <div>
              <label className="block text-xs font-medium text-[#D2D8D1]">Project</label>
              <select
                {...form.register('project_id')}
                className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
              >
                <option value="">Select project...</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-[#D2D8D1]">Task Title</label>
            <input
              type="text"
              {...form.register('title')}
              className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#D2D8D1]">Description</label>
            <textarea
              rows={3}
              {...form.register('description')}
              className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#D2D8D1]">Assign to Intern</label>
              <select
                {...form.register('assigned_to')}
                className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
              >
                <option value="">Select intern...</option>
                {interns.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.full_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#D2D8D1]">Priority</label>
              <select
                {...form.register('priority')}
                className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#D2D8D1]">Start Date</label>
              <input
                type="date"
                {...form.register('start_date')}
                className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#D2D8D1]">Due Date</label>
              <input
                type="date"
                {...form.register('due_date')}
                className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setModalOpen(false);
                setEditingTask(null);
              }}
              className="rounded-lg border border-[#2F362E] px-3.5 py-2 text-sm font-medium text-[#D2D8D1]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saveMutation.isPending}
              className="rounded-lg bg-[#E35252] px-4 py-2 text-sm font-semibold text-white hover:bg-[#C93D3D]"
            >
              {saveMutation.isPending ? 'Saving...' : editingTask ? 'Save Changes' : 'Assign Task'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Task Detail & Comments Modal */}
      <Modal
        open={Boolean(detailTask)}
        onClose={() => setDetailTask(null)}
        title={detailTask?.title || 'Task Details'}
        subtitle={`${detailTask?.project_name || ''} • Assigned to ${detailTask?.assignee_name || ''}`}
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge value={detailTask?.status} />
            <StatusBadge value={detailTask?.priority} />
            {detailTask?.due_date && (
              <span className="text-xs text-[#8F998E]">
                Due {formatDate(detailTask.due_date)}
              </span>
            )}
          </div>
          {detailTask?.description && (
            <p className="text-sm text-[#D2D8D1] whitespace-pre-wrap">{detailTask.description}</p>
          )}

          <div className="border-t border-[#252A24] pt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#8F998E] mb-3">
              Task Comments
            </h3>
            <div className="space-y-2.5 max-h-48 overflow-y-auto mb-3">
              {detailTask?.comments?.length === 0 ? (
                <p className="text-xs text-[#6E776D]">No comments yet.</p>
              ) : (
                detailTask?.comments?.map((c) => (
                  <div key={c.id} className="rounded-lg bg-[#101110]/70 p-3 text-xs">
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-semibold text-[#F4F7F4]">{c.author_name}</span>
                      <span className="text-[#6E776D]">{formatDateTime(c.created_at)}</span>
                    </div>
                    <p className="text-[#D2D8D1]">{c.content}</p>
                  </div>
                ))
              )}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Add a progress comment..."
                className="flex-1 rounded-lg border border-[#2F362E] px-3 py-2 text-sm focus:border-[#EC5F4A] focus:outline-none"
              />
              <button
                type="button"
                disabled={!commentText.trim() || commentMutation.isPending}
                onClick={() =>
                  commentMutation.mutate({ taskId: detailTask.id, content: commentText })
                }
                className="rounded-lg bg-[#E35252] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#C93D3D] disabled:opacity-50"
              >
                Post
              </button>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
