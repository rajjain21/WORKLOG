import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Edit2, GraduationCap, Plus, Search } from 'lucide-react';
import api from '../../services/api';
import Modal from '../../components/common/Modal';
import StatusBadge from '../../components/common/StatusBadge';
import { EmptyState, ErrorState, LoadingState } from '../../components/common/StateViews';
import { formatDate, getErrorMessage } from '../../utils/format';

const internshipSchema = z.object({
  intern_id: z.string().min(1, 'Select an intern'),
  supervisor_id: z.string().min(1, 'Select a supervisor'),
  department: z.string().min(2, 'Department is required'),
  internship_title: z.string().min(2, 'Title is required'),
  start_date: z.string().min(1, 'Start date is required'),
  end_date: z.string().min(1, 'End date is required'),
  status: z.enum(['planned', 'active', 'completed', 'terminated']).default('active'),
  completion_status: z.enum(['in_progress', 'completed', 'incomplete']).default('in_progress'),
});

export default function InternshipsPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['internships', { search, statusFilter }],
    queryFn: async () => {
      const params = new URLSearchParams({ page_size: '50' });
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter) params.set('status_filter', statusFilter);
      return (await api.get(`/internships?${params.toString()}`)).data;
    },
  });

  const { data: internsData } = useQuery({
    queryKey: ['users', 'interns-list'],
    queryFn: async () => (await api.get('/users?role=intern&page_size=100')).data,
  });

  const { data: supervisorsData } = useQuery({
    queryKey: ['users', 'supervisors-list'],
    queryFn: async () => (await api.get('/users?role=supervisor&page_size=100')).data,
  });

  const form = useForm({
    resolver: zodResolver(internshipSchema),
    values: editing
      ? {
          intern_id: editing.intern_id,
          supervisor_id: editing.supervisor_id,
          department: editing.department,
          internship_title: editing.internship_title,
          start_date: editing.start_date,
          end_date: editing.end_date,
          status: editing.status,
          completion_status: editing.completion_status,
        }
      : {
          intern_id: '',
          supervisor_id: '',
          department: 'Engineering',
          internship_title: 'Software Engineering Intern',
          start_date: '',
          end_date: '',
          status: 'active',
          completion_status: 'in_progress',
        },
  });

  const saveMutation = useMutation({
    mutationFn: async (values) => {
      if (editing) {
        const { intern_id, ...rest } = values;
        return (await api.patch(`/internships/${editing.id}`, rest)).data;
      }
      return (await api.post('/internships', values)).data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['internships'] });
      setModalOpen(false);
      setEditing(null);
      setErrorMsg('');
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const items = data?.items || [];
  const interns = internsData?.items || [];
  const supervisors = supervisorsData?.items || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#F4F7F4]">Internship Records</h1>
          <p className="mt-1 text-sm text-[#9BA39A]">
            Manage internship cohorts, supervisor pairings, and historical completion records.
          </p>
        </div>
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
          New Internship
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#252A24] bg-[#191C19] p-4">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#6E776D]" />
          <input
            type="text"
            placeholder="Filter by title or department..."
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
          <option value="planned">Planned</option>
          <option value="active">Active</option>
          <option value="completed">Completed</option>
          <option value="terminated">Terminated</option>
        </select>
      </div>

      {isLoading ? (
        <LoadingState label="Loading internship records..." />
      ) : isError ? (
        <ErrorState onRetry={refetch} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="No internship records"
          description="Create an internship record to pair an intern with a supervisor."
        />
      ) : (
        <div className="rounded-xl border border-[#252A24] bg-[#191C19] shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#141714] border-b border-[#252A24] text-xs uppercase text-[#8F998E]">
                <tr>
                  <th className="px-4 py-3 font-medium">Intern</th>
                  <th className="px-4 py-3 font-medium">Title &amp; Department</th>
                  <th className="px-4 py-3 font-medium">Supervisor</th>
                  <th className="px-4 py-3 font-medium">Period</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Edit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#252A24]">
                {items.map((item) => (
                  <tr key={item.id} className="hover:bg-[#252A24]/50">
                    <td className="px-4 py-3 font-medium text-[#F4F7F4]">
                      {item.intern?.full_name || 'Intern'}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#E5EAE4]">{item.internship_title}</p>
                      <p className="text-xs text-[#8F998E]">{item.department}</p>
                    </td>
                    <td className="px-4 py-3 text-[#D2D8D1]">
                      {item.supervisor?.full_name || 'Supervisor'}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#9BA39A]">
                      {formatDate(item.start_date)} – {formatDate(item.end_date)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <StatusBadge value={item.status} />
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(item);
                          setErrorMsg('');
                          setModalOpen(true);
                        }}
                        className="rounded-lg p-1.5 text-[#8F998E] hover:bg-[#252A24]"
                      >
                        <Edit2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditing(null);
        }}
        title={editing ? 'Update Internship Record' : 'Create Internship Record'}
      >
        {errorMsg && (
          <p className="mb-3 rounded-lg bg-rose-950/40 px-3 py-2 text-xs text-rose-200 border border-rose-500/40">
            {errorMsg}
          </p>
        )}
        <form onSubmit={form.handleSubmit((v) => saveMutation.mutate(v))} className="space-y-3.5">
          {!editing && (
            <div>
              <label className="block text-xs font-medium text-[#D2D8D1]">Intern</label>
              <select
                {...form.register('intern_id')}
                className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
              >
                <option value="">Select intern...</option>
                {interns.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.full_name} ({i.email})
                  </option>
                ))}
              </select>
              {form.formState.errors.intern_id && (
                <p className="mt-1 text-xs text-rose-400">
                  {form.formState.errors.intern_id.message}
                </p>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#D2D8D1]">Assigned Supervisor</label>
            <select
              {...form.register('supervisor_id')}
              className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
            >
              <option value="">Select supervisor...</option>
              {supervisors.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.full_name} ({s.department || 'General'})
                </option>
              ))}
            </select>
            {form.formState.errors.supervisor_id && (
              <p className="mt-1 text-xs text-rose-400">
                {form.formState.errors.supervisor_id.message}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#D2D8D1]">Internship Title</label>
              <input
                type="text"
                {...form.register('internship_title')}
                className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#D2D8D1]">Department</label>
              <input
                type="text"
                {...form.register('department')}
                className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
              />
            </div>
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

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#D2D8D1]">Status</label>
              <select
                {...form.register('status')}
                className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
              >
                <option value="planned">Planned</option>
                <option value="active">Active</option>
                <option value="completed">Completed</option>
                <option value="terminated">Terminated</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#D2D8D1]">Completion</label>
              <select
                {...form.register('completion_status')}
                className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
              >
                <option value="in_progress">In Progress</option>
                <option value="completed">Completed</option>
                <option value="incomplete">Incomplete</option>
              </select>
            </div>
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
              {saveMutation.isPending ? 'Saving...' : editing ? 'Update' : 'Create'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
