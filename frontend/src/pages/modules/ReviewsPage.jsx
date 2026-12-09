import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ClipboardCheck, Clock, Paperclip, RotateCcw } from 'lucide-react';
import api from '../../services/api';
import Modal from '../../components/common/Modal';
import StatusBadge from '../../components/common/StatusBadge';
import { EmptyState, ErrorState, LoadingState } from '../../components/common/StateViews';
import { formatDate, formatDateTime, getErrorMessage } from '../../utils/format';

export default function ReviewsPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState('pending');
  const [internFilter, setInternFilter] = useState('');
  const [selectedWorklog, setSelectedWorklog] = useState(null);
  const [comment, setComment] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const { data: pendingData, isLoading: loadingPending, isError: errPending, refetch } = useQuery({
    queryKey: ['reviews', 'pending', internFilter],
    queryFn: async () => {
      const params = new URLSearchParams({ page_size: '50' });
      if (internFilter) params.set('intern_id', internFilter);
      return (await api.get(`/reviews/pending?${params.toString()}`)).data;
    },
  });

  const { data: historyData, isLoading: loadingHistory } = useQuery({
    queryKey: ['worklogs', 'review-history', internFilter],
    queryFn: async () => {
      const params = new URLSearchParams({ page_size: '50' });
      if (internFilter) params.set('intern_id', internFilter);
      return (await api.get(`/worklogs?${params.toString()}`)).data;
    },
    enabled: tab === 'history',
  });

  const { data: internsData } = useQuery({
    queryKey: ['users', 'assigned-interns'],
    queryFn: async () => (await api.get('/users?role=intern&page_size=100')).data,
  });

  const reviewMutation = useMutation({
    mutationFn: async ({ worklogId, action, reviewComment }) =>
      (
        await api.post(`/worklogs/${worklogId}/reviews`, {
          action,
          comment: reviewComment || null,
        })
      ).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['reviews'] });
      queryClient.invalidateQueries({ queryKey: ['worklogs'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setSelectedWorklog(null);
      setComment('');
      setErrorMsg('');
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const pendingItems = pendingData?.items || [];
  const historyItems = (historyData?.items || []).filter((w) => w.status !== 'draft');
  const interns = internsData?.items || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#F4F7F4]">Worklog Review Queue</h1>
          <p className="mt-1 text-sm text-[#9BA39A]">
            Inspect daily intern submissions, attachments, and record approval decisions.
          </p>
        </div>
        <div className="flex rounded-lg border border-[#252A24] bg-[#191C19] p-1">
          <button
            type="button"
            onClick={() => setTab('pending')}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
              tab === 'pending' ? 'bg-[#E35252] text-white' : 'text-[#9BA39A] hover:text-[#F4F7F4]'
            }`}
          >
            Pending ({pendingItems.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
              tab === 'history' ? 'bg-[#E35252] text-white' : 'text-[#9BA39A] hover:text-[#F4F7F4]'
            }`}
          >
            All Submissions
          </button>
        </div>
      </div>

      <div className="flex items-center gap-3 rounded-xl border border-[#252A24] bg-[#191C19] p-4">
        <span className="text-xs font-medium uppercase tracking-wider text-[#8F998E]">Intern</span>
        <select
          value={internFilter}
          onChange={(e) => setInternFilter(e.target.value)}
          className="rounded-lg border border-[#2F362E] bg-[#191C19] px-3 py-1.5 text-sm"
        >
          <option value="">All Assigned Interns</option>
          {interns.map((i) => (
            <option key={i.id} value={i.id}>
              {i.full_name}
            </option>
          ))}
        </select>
      </div>

      {tab === 'pending' ? (
        loadingPending ? (
          <LoadingState label="Loading pending submissions..." />
        ) : errPending ? (
          <ErrorState onRetry={refetch} />
        ) : pendingItems.length === 0 ? (
          <EmptyState
            icon={ClipboardCheck}
            title="Review queue is clear"
            description="All submitted daily worklogs from your interns have been reviewed."
          />
        ) : (
          <div className="space-y-3">
            {pendingItems.map((w) => (
              <div
                key={w.id}
                className="rounded-xl border border-[#252A24] bg-[#191C19] p-5 shadow-2xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[#F4F7F4]">{w.intern_name}</span>
                      <span className="text-xs text-[#6E776D]">•</span>
                      <span className="text-sm font-medium text-[#C93D3D]">{w.project_name}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#8F998E]">
                      Work Date: {formatDate(w.work_date)} • Submitted {formatDateTime(w.submitted_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-md bg-[#252A24] px-2 py-0.5 text-xs font-medium text-[#D2D8D1]">
                      <Clock className="h-3 w-3" />
                      {w.hours_spent}h
                    </span>
                    <StatusBadge value={w.status} />
                  </div>
                </div>

                <p className="mt-3 text-sm text-[#D2D8D1] whitespace-pre-wrap">{w.description}</p>
                {w.blockers && (
                  <p className="mt-2 text-xs text-amber-200 bg-amber-950/40 border border-amber-500/30 rounded-md px-2.5 py-1.5">
                    <strong>Blockers:</strong> {w.blockers}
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
                        <Paperclip className="h-3 w-3" />
                        {att.file_name}
                      </a>
                    ))}
                  </div>
                )}

                <div className="mt-4 pt-3 border-t border-[#252A24] flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedWorklog(w);
                      setComment('');
                      setErrorMsg('');
                    }}
                    className="rounded-lg bg-[#E35252] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#C93D3D]"
                  >
                    Review Submission
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : loadingHistory ? (
        <LoadingState label="Loading submission history..." />
      ) : (
        <div className="rounded-xl border border-[#252A24] bg-[#191C19] shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#141714] border-b border-[#252A24] text-xs uppercase text-[#8F998E]">
                <tr>
                  <th className="px-4 py-3 font-medium">Intern</th>
                  <th className="px-4 py-3 font-medium">Date &amp; Project</th>
                  <th className="px-4 py-3 font-medium">Hours</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Latest Feedback</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#252A24]">
                {historyItems.map((w) => (
                  <tr key={w.id}>
                    <td className="px-4 py-3 font-medium text-[#F4F7F4]">{w.intern_name}</td>
                    <td className="px-4 py-3">
                      <p className="text-[#E5EAE4]">{formatDate(w.work_date)}</p>
                      <p className="text-xs text-[#8F998E]">{w.project_name}</p>
                    </td>
                    <td className="px-4 py-3 tabular-nums text-[#D2D8D1]">{w.hours_spent}h</td>
                    <td className="px-4 py-3">
                      <StatusBadge value={w.status} />
                    </td>
                    <td className="px-4 py-3 text-xs text-[#9BA39A] max-w-xs truncate">
                      {w.reviews?.[0]?.comment || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={Boolean(selectedWorklog)}
        onClose={() => setSelectedWorklog(null)}
        title={`Review Worklog — ${selectedWorklog?.intern_name || ''}`}
        subtitle={`${selectedWorklog?.project_name || ''} • ${formatDate(selectedWorklog?.work_date)} (${selectedWorklog?.hours_spent}h)`}
        maxWidth="max-w-xl"
      >
        {errorMsg && (
          <p className="mb-3 rounded-lg bg-rose-950/40 px-3 py-2 text-xs text-rose-200 border border-rose-500/40">
            {errorMsg}
          </p>
        )}
        <div className="space-y-4">
          <div className="rounded-lg border border-[#252A24] bg-[#101110]/70 p-3.5 text-sm text-[#E5EAE4] whitespace-pre-wrap">
            {selectedWorklog?.description}
          </div>

          <div>
            <label className="block text-xs font-medium text-[#D2D8D1]">
              Review Feedback (required when requesting changes)
            </label>
            <textarea
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Provide constructive feedback or approval notes..."
              className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm focus:border-[#EC5F4A] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={reviewMutation.isPending}
              onClick={() =>
                reviewMutation.mutate({
                  worklogId: selectedWorklog.id,
                  action: 'changes_requested',
                  reviewComment: comment,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-orange-500/40 bg-orange-950/40 px-3.5 py-2 text-sm font-semibold text-orange-300 hover:bg-orange-900/50"
            >
              <RotateCcw className="h-4 w-4" />
              Request Changes
            </button>
            <button
              type="button"
              disabled={reviewMutation.isPending}
              onClick={() =>
                reviewMutation.mutate({
                  worklogId: selectedWorklog.id,
                  action: 'approved',
                  reviewComment: comment,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#B5E853] px-4 py-2 text-sm font-bold text-[#101110] hover:bg-[#D9F99D]"
            >
              <CheckCircle2 className="h-4 w-4" />
              Approve Worklog
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
