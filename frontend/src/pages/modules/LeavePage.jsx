import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarOff, CheckCircle2, Paperclip, Plus, Upload, XCircle } from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import Modal from '../../components/common/Modal';
import StatusBadge from '../../components/common/StatusBadge';
import { EmptyState, ErrorState, LoadingState } from '../../components/common/StateViews';
import { formatDate, getErrorMessage } from '../../utils/format';

export default function LeavePage() {
  const { user } = useAuth();
  const isIntern = user?.role === 'intern';
  const canReview = user?.role === 'admin' || user?.role === 'supervisor';
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState('');
  const [applyOpen, setApplyOpen] = useState(false);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reason, setReason] = useState('');
  const [attachmentFile, setAttachmentFile] = useState(null);

  const [reviewTarget, setReviewTarget] = useState(null);
  const [reviewComment, setReviewComment] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['leave-requests', statusFilter],
    queryFn: async () => {
      const params = new URLSearchParams({ page_size: '50' });
      if (statusFilter) params.set('status_filter', statusFilter);
      return (await api.get(`/leave-requests?${params.toString()}`)).data;
    },
  });

  const applyMutation = useMutation({
    mutationFn: async () => {
      const created = (
        await api.post('/leave-requests', {
          start_date: startDate,
          end_date: endDate,
          reason,
        })
      ).data;
      if (attachmentFile) {
        const fd = new FormData();
        fd.append('file', attachmentFile);
        await api.post(`/leave-requests/${created.id}/attachment`, fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
      }
      return created;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leave-requests'] });
      setApplyOpen(false);
      setStartDate('');
      setEndDate('');
      setReason('');
      setAttachmentFile(null);
      setErrorMsg('');
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const reviewMutation = useMutation({
    mutationFn: async ({ id, status }) =>
      (
        await api.patch(`/leave-requests/${id}`, {
          status,
          review_comment: reviewComment || null,
        })
      ).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leave-requests'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setReviewTarget(null);
      setReviewComment('');
      setErrorMsg('');
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const leaves = data?.items || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#F4F7F4]">Leave Management</h1>
          <p className="mt-1 text-sm text-[#9BA39A]">
            Submit leave applications and track supervisor approval decisions.
          </p>
        </div>
        {isIntern && (
          <button
            type="button"
            onClick={() => {
              setErrorMsg('');
              setApplyOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#E35252] px-4 py-2 text-sm font-semibold text-white hover:bg-[#C93D3D]"
          >
            <Plus className="h-4 w-4" />
            Apply for Leave
          </button>
        )}
      </div>

      <div className="flex items-center gap-3 rounded-xl border border-[#252A24] bg-[#191C19] p-4">
        <span className="text-xs font-medium uppercase tracking-wider text-[#8F998E]">Status</span>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-[#2F362E] bg-[#191C19] px-3 py-1.5 text-sm"
        >
          <option value="">All Requests</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>

      {isLoading ? (
        <LoadingState label="Loading leave requests..." />
      ) : isError ? (
        <ErrorState onRetry={refetch} />
      ) : leaves.length === 0 ? (
        <EmptyState
          icon={CalendarOff}
          title="No leave requests"
          description="Leave applications and review decisions will appear here."
        />
      ) : (
        <div className="space-y-3">
          {leaves.map((lr) => (
            <div
              key={lr.id}
              className="rounded-xl border border-[#252A24] bg-[#191C19] p-5 shadow-2xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    {!isIntern && (
                      <span className="text-sm font-semibold text-[#F4F7F4]">{lr.user_name}</span>
                    )}
                    <span className="text-sm font-medium text-[#C93D3D]">
                      {formatDate(lr.start_date)} – {formatDate(lr.end_date)}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-[#D2D8D1]">{lr.reason}</p>
                </div>
                <StatusBadge value={lr.status} />
              </div>

              {lr.attachment_url && (
                <a
                  href={lr.attachment_url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-[#252A24] bg-[#101110]/70 px-2.5 py-1 text-xs font-medium text-[#D2D8D1] hover:bg-[#252A24]"
                >
                  <Paperclip className="h-3 w-3" />
                  {lr.attachment_name || 'Attachment'}
                </a>
              )}

              {lr.reviewer_name && (
                <p className="mt-3 rounded-lg bg-[#101110]/70 px-3 py-2 text-xs text-[#9BA39A]">
                  <strong>Reviewed by {lr.reviewer_name}:</strong>{' '}
                  {lr.review_comment || lr.status}
                </p>
              )}

              {canReview && lr.status === 'pending' && (
                <div className="mt-4 pt-3 border-t border-[#252A24] flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setReviewTarget(lr);
                      setReviewComment('');
                      setErrorMsg('');
                    }}
                    className="rounded-lg bg-[#E35252] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#C93D3D]"
                  >
                    Review Request
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Apply Leave Modal */}
      <Modal open={applyOpen} onClose={() => setApplyOpen(false)} title="Submit Leave Request">
        {errorMsg && (
          <p className="mb-3 rounded-lg bg-rose-950/40 px-3 py-2 text-xs text-rose-200 border border-rose-500/40">
            {errorMsg}
          </p>
        )}
        <div className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#D2D8D1]">Start Date</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#D2D8D1]">End Date</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#D2D8D1]">Reason</label>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain the reason for your leave..."
              className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#D2D8D1] mb-1">
              Supporting Document (Optional)
            </label>
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-[#2F362E] bg-[#101110]/70 px-3 py-2.5 text-xs font-medium text-[#9BA39A] hover:bg-[#252A24]">
              <Upload className="h-4 w-4" />
              <span>{attachmentFile ? attachmentFile.name : 'Upload PDF or Image'}</span>
              <input
                type="file"
                className="hidden"
                onChange={(e) => setAttachmentFile(e.target.files?.[0] || null)}
              />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setApplyOpen(false)}
              className="rounded-lg border border-[#2F362E] px-3.5 py-2 text-sm font-medium text-[#D2D8D1]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={applyMutation.isPending}
              onClick={() => applyMutation.mutate()}
              className="rounded-lg bg-[#E35252] px-4 py-2 text-sm font-semibold text-white hover:bg-[#C93D3D]"
            >
              {applyMutation.isPending ? 'Submitting...' : 'Submit Request'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Review Leave Modal */}
      <Modal
        open={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title={`Review Leave — ${reviewTarget?.user_name || ''}`}
      >
        {errorMsg && (
          <p className="mb-3 rounded-lg bg-rose-950/40 px-3 py-2 text-xs text-rose-200">{errorMsg}</p>
        )}
        <div className="space-y-3.5">
          <p className="text-sm text-[#D2D8D1]">
            <strong>Dates:</strong> {formatDate(reviewTarget?.start_date)} to{' '}
            {formatDate(reviewTarget?.end_date)}
          </p>
          <p className="text-sm text-[#D2D8D1]">{reviewTarget?.reason}</p>
          <div>
            <label className="block text-xs font-medium text-[#D2D8D1]">Comment (Optional)</label>
            <textarea
              rows={2}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={reviewMutation.isPending}
              onClick={() => reviewMutation.mutate({ id: reviewTarget.id, status: 'rejected' })}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-950/40 px-3.5 py-2 text-sm font-semibold text-rose-300 hover:bg-rose-900/50"
            >
              <XCircle className="h-4 w-4" />
              Reject
            </button>
            <button
              type="button"
              disabled={reviewMutation.isPending}
              onClick={() => reviewMutation.mutate({ id: reviewTarget.id, status: 'approved' })}
              className="inline-flex items-center gap-1 rounded-lg bg-[#B5E853] px-4 py-2 text-sm font-bold text-[#101110] hover:bg-[#D9F99D]"
            >
              <CheckCircle2 className="h-4 w-4" />
              Approve
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
