import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageSquareText, Send } from 'lucide-react';
import api from '../../services/api';
import Modal from '../../components/common/Modal';
import StatusBadge from '../../components/common/StatusBadge';
import { EmptyState, ErrorState, LoadingState } from '../../components/common/StateViews';
import { formatDate, formatDateTime, getErrorMessage } from '../../utils/format';

export default function FeedbackPage() {
  const queryClient = useQueryClient();
  const [reviseTarget, setReviseTarget] = useState(null);
  const [description, setDescription] = useState('');
  const [hoursSpent, setHoursSpent] = useState(6);
  const [blockers, setBlockers] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['worklogs', 'feedback-view'],
    queryFn: async () => (await api.get('/worklogs?page_size=50')).data,
  });

  const resubmitMutation = useMutation({
    mutationFn: async () => {
      await api.patch(`/worklogs/${reviseTarget.id}`, {
        description,
        hours_spent: Number(hoursSpent),
        blockers: blockers || null,
      });
      return (await api.post(`/worklogs/${reviseTarget.id}/submit`)).data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['worklogs'] });
      setReviseTarget(null);
      setErrorMsg('');
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  if (isLoading) return <LoadingState label="Loading supervisor feedback..." />;
  if (isError) return <ErrorState onRetry={refetch} />;

  const reviewedLogs = (data?.items || []).filter((w) => w.reviews && w.reviews.length > 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#F4F7F4]">Supervisor Feedback</h1>
        <p className="mt-1 text-sm text-[#9BA39A]">
          Review comments on your submitted worklogs and resubmit returned reports.
        </p>
      </div>

      {reviewedLogs.length === 0 ? (
        <EmptyState
          icon={MessageSquareText}
          title="No supervisor reviews yet"
          description="Feedback from your supervisor will appear here after your worklogs are reviewed."
        />
      ) : (
        <div className="space-y-4">
          {reviewedLogs.map((wl) => (
            <div key={wl.id} className="rounded-xl border border-[#252A24] bg-[#191C19] p-5 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-sm font-semibold text-[#F4F7F4]">
                    {formatDate(wl.work_date)} — {wl.project_name}
                  </span>
                  <span className="ml-2 text-xs text-[#8F998E]">({wl.hours_spent}h)</span>
                </div>
                <StatusBadge value={wl.status} />
              </div>

              <p className="mt-2 text-sm text-[#D2D8D1]">{wl.description}</p>

              <div className="mt-3 space-y-2">
                {wl.reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="rounded-lg border border-[#252A24] bg-[#101110]/70 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[#F4F7F4]">
                          {rev.reviewer_name || 'Supervisor'}
                        </span>
                        <StatusBadge value={rev.action} />
                      </div>
                      <span className="text-[#6E776D]">{formatDateTime(rev.created_at)}</span>
                    </div>
                    <p className="mt-1 text-[#D2D8D1]">
                      {rev.comment || 'Approved without additional comments.'}
                    </p>
                  </div>
                ))}
              </div>

              {wl.status === 'changes_requested' && (
                <div className="mt-4 flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setReviseTarget(wl);
                      setDescription(wl.description);
                      setHoursSpent(Number(wl.hours_spent));
                      setBlockers(wl.blockers || '');
                      setErrorMsg('');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#E35252] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#C93D3D]"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Revise &amp; Resubmit
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(reviseTarget)}
        onClose={() => setReviseTarget(null)}
        title="Revise & Resubmit Worklog"
        subtitle={`Original date: ${formatDate(reviseTarget?.work_date)}`}
      >
        {errorMsg && (
          <p className="mb-3 rounded-lg bg-rose-950/40 px-3 py-2 text-xs text-rose-200">{errorMsg}</p>
        )}
        <div className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-[#D2D8D1]">Hours Spent</label>
            <input
              type="number"
              step="0.5"
              min="0.5"
              max="16"
              value={hoursSpent}
              onChange={(e) => setHoursSpent(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#D2D8D1]">Updated Description</label>
            <textarea
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#D2D8D1]">Blockers</label>
            <input
              type="text"
              value={blockers}
              onChange={(e) => setBlockers(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setReviseTarget(null)}
              className="rounded-lg border border-[#2F362E] px-3.5 py-2 text-sm font-medium text-[#D2D8D1]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={resubmitMutation.isPending}
              onClick={() => resubmitMutation.mutate()}
              className="rounded-lg bg-[#E35252] px-4 py-2 text-sm font-semibold text-white hover:bg-[#C93D3D]"
            >
              {resubmitMutation.isPending ? 'Submitting...' : 'Save & Resubmit'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
