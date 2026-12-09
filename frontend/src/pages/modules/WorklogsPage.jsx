import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Clock,
  Edit2,
  FileText,
  History,
  Info,
  Paperclip,
  Plus,
  Send,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import api from '../../services/api';
import Modal from '../../components/common/Modal';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import StatusBadge from '../../components/common/StatusBadge';
import { EmptyState, ErrorState, LoadingState } from '../../components/common/StateViews';
import { formatDate, formatDateTime, getErrorMessage } from '../../utils/format';

const worklogSchema = z.object({
  project_id: z.string().min(1, 'Select a project'),
  task_id: z.string().optional(),
  work_date: z.string().min(1, 'Work date is required'),
  hours_spent: z.coerce
    .number()
    .gt(0, 'Hours must be greater than 0')
    .max(16, 'Daily entry cannot exceed 16 hours'),
  description: z.string().min(5, 'Describe your work in at least 5 characters'),
  blockers: z.string().optional(),
});

export default function WorklogsPage({ defaultOpenCreate = false }) {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(defaultOpenCreate);
  const [editing, setEditing] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [versionsTarget, setVersionsTarget] = useState(null);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (defaultOpenCreate) {
      setEditing(null);
      setModalOpen(true);
    }
  }, [defaultOpenCreate]);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['worklogs', { statusFilter }],
    queryFn: async () => {
      const params = new URLSearchParams({ page_size: '50' });
      if (statusFilter) params.set('status_filter', statusFilter);
      return (await api.get(`/worklogs?${params.toString()}`)).data;
    },
  });

  const { data: projectsData } = useQuery({
    queryKey: ['projects', 'my-projects'],
    queryFn: async () => (await api.get('/projects?page_size=100')).data,
  });

  const { data: tasksData } = useQuery({
    queryKey: ['tasks', 'my-tasks'],
    queryFn: async () => (await api.get('/tasks?page_size=100')).data,
  });

  const { data: versionsData } = useQuery({
    queryKey: ['worklog-versions', versionsTarget?.id],
    queryFn: async () => (await api.get(`/worklogs/${versionsTarget.id}/versions`)).data,
    enabled: Boolean(versionsTarget),
  });

  const form = useForm({
    resolver: zodResolver(worklogSchema),
    values: editing
      ? {
          project_id: editing.project_id,
          task_id: editing.task_id || '',
          work_date: editing.work_date,
          hours_spent: Number(editing.hours_spent),
          description: editing.description,
          blockers: editing.blockers || '',
        }
      : {
          project_id: '',
          task_id: '',
          work_date: new Date().toISOString().slice(0, 10),
          hours_spent: 6,
          description: '',
          blockers: '',
        },
  });

  const selectedProjectId = form.watch('project_id');
  const projectTasks = (tasksData?.items || []).filter(
    (t) => !selectedProjectId || t.project_id === selectedProjectId
  );

  const saveWorklogMutation = useMutation({
    mutationFn: async ({ values, submitAfter }) => {
      const payload = {
        project_id: values.project_id,
        task_id: values.task_id || null,
        work_date: values.work_date,
        hours_spent: values.hours_spent,
        description: values.description,
        blockers: values.blockers || null,
      };

      let worklog;
      if (editing) {
        worklog = (await api.patch(`/worklogs/${editing.id}`, payload)).data;
      } else {
        worklog = (await api.post('/worklogs', { ...payload, submit: false })).data;
      }

      for (const file of selectedFiles) {
        const fd = new FormData();
        fd.append('file', file);
        await api.post(`/worklogs/${worklog.id}/attachments`, fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
      }

      if (submitAfter) {
        worklog = (await api.post(`/worklogs/${worklog.id}/submit`)).data;
      }
      return worklog;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['worklogs'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setModalOpen(false);
      setEditing(null);
      setSelectedFiles([]);
      setErrorMsg('');
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const quickSubmitMutation = useMutation({
    mutationFn: async (id) => (await api.post(`/worklogs/${id}/submit`)).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['worklogs'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const deleteDraftMutation = useMutation({
    mutationFn: async (id) => (await api.delete(`/worklogs/${id}`)).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['worklogs'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setDeleteTarget(null);
    },
  });

  const deleteAttachmentMutation = useMutation({
    mutationFn: async ({ worklogId, attachmentId }) =>
      (await api.delete(`/worklogs/${worklogId}/attachments/${attachmentId}`)).data,
    onSuccess: async (_, vars) => {
      await queryClient.invalidateQueries({ queryKey: ['worklogs'] });
      const refreshed = (await api.get(`/worklogs/${vars.worklogId}`)).data;
      setEditing(refreshed);
    },
  });

  const worklogs = data?.items || [];
  const projects = projectsData?.items || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#F4F7F4]">Daily Worklogs</h1>
          <p className="mt-1 text-sm text-[#9BA39A]">
            Save daily progress as drafts, attach screenshots, and submit for supervisor approval.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setSelectedFiles([]);
            setErrorMsg('');
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#E35252] px-4 py-2 text-sm font-semibold text-white hover:bg-[#C93D3D]"
        >
          <Plus className="h-4 w-4" />
          New Worklog
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#FB7B52] bg-[#FB7B52]/20 px-4 py-3 text-xs text-[#C93D3D]">
        <Info className="h-4 w-4 text-[#C93D3D] shrink-0" />
        <span>
          <strong>Workflow:</strong> Save Draft → Attach Screenshots/Docs → Submit for Review →
          Supervisor Approves or Requests Changes → Approved entries power PDF Reports &amp; Internship Diary.
        </span>
      </div>

      <div className="flex items-center gap-3 rounded-xl border border-[#252A24] bg-[#191C19] p-4">
        <span className="text-xs font-medium uppercase tracking-wider text-[#8F998E]">Status</span>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-[#2F362E] bg-[#191C19] px-3 py-1.5 text-sm"
        >
          <option value="">All Worklogs</option>
          <option value="draft">Draft</option>
          <option value="submitted">Submitted</option>
          <option value="changes_requested">Changes Requested</option>
          <option value="approved">Approved</option>
        </select>
      </div>

      {isLoading ? (
        <LoadingState label="Loading worklogs..." />
      ) : isError ? (
        <ErrorState onRetry={refetch} />
      ) : worklogs.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No worklogs recorded yet"
          description="Create your first daily worklog to document your internship progress."
        />
      ) : (
        <div className="space-y-3">
          {worklogs.map((w) => {
            const isEditable = w.status === 'draft' || w.status === 'changes_requested';
            const latestReview = w.reviews?.[0];
            return (
              <div
                key={w.id}
                className="rounded-xl border border-[#252A24] bg-[#191C19] p-5 shadow-2xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[#F4F7F4]">
                        {formatDate(w.work_date)}
                      </span>
                      <span className="text-xs text-[#6E776D]">•</span>
                      <span className="text-sm font-medium text-[#C93D3D]">{w.project_name}</span>
                      {w.task_title && (
                        <>
                          <span className="text-xs text-[#6E776D]">•</span>
                          <span className="text-xs text-[#9BA39A]">{w.task_title}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-md bg-[#252A24] px-2 py-0.5 text-xs font-medium text-[#D2D8D1] tabular-nums">
                      <Clock className="h-3 w-3" />
                      {w.hours_spent}h
                    </span>
                    <StatusBadge value={w.status} />
                  </div>
                </div>

                <p className="mt-3 text-sm text-[#D2D8D1] whitespace-pre-wrap">{w.description}</p>

                {w.blockers && (
                  <p className="mt-2 text-xs text-[#8F998E]">
                    <span className="font-semibold text-[#D2D8D1]">Blockers:</span> {w.blockers}
                  </p>
                )}

                {w.attachments?.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {w.attachments.map((att) => (
                      <a
                        key={att.id}
                        href={att.file_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#252A24] bg-[#101110]/70 px-2.5 py-1 text-xs font-medium text-[#D2D8D1] hover:bg-[#252A24]"
                      >
                        <Paperclip className="h-3 w-3 text-[#8F998E]" />
                        {att.file_name}
                      </a>
                    ))}
                  </div>
                )}

                {latestReview && (
                  <div className="mt-3 rounded-lg border border-[#252A24] bg-[#101110]/70 px-3.5 py-2.5 text-xs">
                    <span className="font-semibold text-[#E5EAE4]">
                      Latest Review ({latestReview.reviewer_name}):
                    </span>{' '}
                    <span className="text-[#9BA39A]">{latestReview.comment || 'Approved.'}</span>
                  </div>
                )}

                <div className="mt-4 pt-3 border-t border-[#252A24] flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setVersionsTarget(w)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#8F998E] hover:text-[#E5EAE4]"
                  >
                    <History className="h-3.5 w-3.5" />
                    Version history
                  </button>

                  {isEditable && (
                    <div className="flex items-center gap-2">
                      {w.status === 'draft' && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(w)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-900/50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete Draft
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(w);
                          setSelectedFiles([]);
                          setErrorMsg('');
                          setModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#2F362E] bg-[#191C19] px-3 py-1.5 text-xs font-medium text-[#D2D8D1] hover:bg-[#101110]/70"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => quickSubmitMutation.mutate(w.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#E35252] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#C93D3D]"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Submit for Review
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Worklog Modal */}
      <Modal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditing(null);
        }}
        title={editing ? 'Revise Worklog' : 'Create Daily Worklog'}
        subtitle="Save as draft or submit directly to your supervisor"
        maxWidth="max-w-xl"
      >
        {errorMsg && (
          <p className="mb-3 rounded-lg bg-rose-950/40 px-3 py-2 text-xs text-rose-200 border border-rose-500/40">
            {errorMsg}
          </p>
        )}
        <form className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
              {form.formState.errors.project_id && (
                <p className="mt-1 text-xs text-rose-400">
                  {form.formState.errors.project_id.message}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#D2D8D1]">
                Associated Task (Optional)
              </label>
              <select
                {...form.register('task_id')}
                className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
              >
                <option value="">General project work</option>
                {projectTasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#D2D8D1]">Work Date</label>
              <input
                type="date"
                {...form.register('work_date')}
                className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#D2D8D1]">Hours Spent</label>
              <input
                type="number"
                step="0.5"
                min="0.5"
                max="16"
                {...form.register('hours_spent')}
                className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
              />
              {form.formState.errors.hours_spent && (
                <p className="mt-1 text-xs text-rose-400">
                  {form.formState.errors.hours_spent.message}
                </p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#D2D8D1]">Work Description</label>
            <textarea
              rows={4}
              placeholder="Summarize what you built, tested, or documented today..."
              {...form.register('description')}
              className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
            />
            {form.formState.errors.description && (
              <p className="mt-1 text-xs text-rose-400">
                {form.formState.errors.description.message}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-[#D2D8D1]">
              Challenges / Blockers (Optional)
            </label>
            <textarea
              rows={2}
              placeholder="Any blockers or pending clarifications?"
              {...form.register('blockers')}
              className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#D2D8D1] mb-1">
              Screenshots or Documents
            </label>
            {editing?.attachments?.length > 0 && (
              <div className="mb-2 flex flex-wrap gap-2">
                {editing.attachments.map((att) => (
                  <span
                    key={att.id}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#252A24] bg-[#101110]/70 px-2.5 py-1 text-xs text-[#D2D8D1]"
                  >
                    <Paperclip className="h-3 w-3 text-[#8F998E]" />
                    <span>{att.file_name}</span>
                    <button
                      type="button"
                      onClick={() =>
                        deleteAttachmentMutation.mutate({
                          worklogId: editing.id,
                          attachmentId: att.id,
                        })
                      }
                      aria-label={`Remove ${att.file_name}`}
                      className="rounded p-0.5 text-[#6E776D] hover:bg-rose-950/50 hover:text-rose-400"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-[#2F362E] bg-[#101110]/70 px-4 py-3 text-xs font-medium text-[#9BA39A] hover:bg-[#252A24]">
              <Upload className="h-4 w-4 text-[#8F998E]" />
              <span>
                {selectedFiles.length > 0
                  ? `${selectedFiles.length} file(s) selected`
                  : 'Attach PNG, JPG, PDF, or DOC (max 10MB)'}
              </span>
              <input
                type="file"
                multiple
                className="hidden"
                onChange={(e) => setSelectedFiles(Array.from(e.target.files || []))}
              />
            </label>
          </div>

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-[#2F362E] px-3.5 py-2 text-sm font-medium text-[#D2D8D1]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saveWorklogMutation.isPending}
              onClick={form.handleSubmit((values) =>
                saveWorklogMutation.mutate({ values, submitAfter: false })
              )}
              className="rounded-lg border border-[#FB7B52] bg-[#FB7B52]/25 px-3.5 py-2 text-sm font-semibold text-[#C93D3D] hover:bg-[#FB7B52]/40"
            >
              Save Draft
            </button>
            <button
              type="button"
              disabled={saveWorklogMutation.isPending}
              onClick={form.handleSubmit((values) =>
                saveWorklogMutation.mutate({ values, submitAfter: true })
              )}
              className="rounded-lg bg-[#E35252] px-4 py-2 text-sm font-semibold text-white hover:bg-[#C93D3D]"
            >
              {saveWorklogMutation.isPending ? 'Submitting...' : 'Submit Report'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Version History Modal */}
      <Modal
        open={Boolean(versionsTarget)}
        onClose={() => setVersionsTarget(null)}
        title="Submission Version History"
        subtitle={`Worklog for ${formatDate(versionsTarget?.work_date)}`}
      >
        {!versionsData || versionsData.length === 0 ? (
          <p className="py-6 text-center text-sm text-[#8F998E]">
            No submitted snapshots yet. Versions are recorded each time a worklog is submitted.
          </p>
        ) : (
          <div className="space-y-3">
            {versionsData.map((v) => (
              <div key={v.id} className="rounded-lg border border-[#252A24] bg-[#101110]/70 p-3.5 text-xs">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-semibold text-[#F4F7F4]">Version {v.version_number}</span>
                  <span className="text-[#6E776D]">{formatDateTime(v.created_at)}</span>
                </div>
                <p className="text-[#D2D8D1] whitespace-pre-wrap">
                  {v.content_snapshot?.description}
                </p>
                <p className="mt-1 text-[#8F998E]">
                  Hours: {v.content_snapshot?.hours_spent}h
                </p>
              </div>
            ))}
          </div>
        )}
      </Modal>
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Draft Worklog"
        message={`Delete your draft worklog for ${formatDate(deleteTarget?.work_date)}? This cannot be undone.`}
        confirmLabel="Delete Draft"
        variant="danger"
        loading={deleteDraftMutation.isPending}
        onConfirm={() => deleteDraftMutation.mutate(deleteTarget.id)}
      />
    </div>
  );
}
