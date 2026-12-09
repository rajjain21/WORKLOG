import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Check, CheckCheck } from 'lucide-react';
import api from '../../services/api';
import { EmptyState, ErrorState, LoadingState } from '../../components/common/StateViews';
import { formatDateTime } from '../../utils/format';

export default function NotificationsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['notifications', 'all'],
    queryFn: async () => (await api.get('/notifications?limit=100')).data,
  });

  const markRead = useMutation({
    mutationFn: async (id) => api.patch(`/notifications/${id}/read`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const markAllRead = useMutation({
    mutationFn: async () => api.post('/notifications/read-all'),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  if (isLoading) return <LoadingState label="Loading notifications..." />;
  if (isError) return <ErrorState onRetry={refetch} />;

  const items = data?.items || [];
  const unreadCount = data?.unread_count || 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#F4F7F4]">Notifications</h1>
          <p className="mt-1 text-sm text-[#9BA39A]">
            {unreadCount} unread notification{unreadCount === 1 ? '' : 's'}
          </p>
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={() => markAllRead.mutate()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#2F362E] bg-[#191C19] px-3.5 py-2 text-sm font-medium text-[#D2D8D1] hover:bg-[#101110]/70"
          >
            <CheckCheck className="h-4 w-4 text-[#C93D3D]" />
            Mark all as read
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="All caught up"
          description="You will see task assignments, worklog review decisions, and leave updates here."
        />
      ) : (
        <div className="rounded-xl border border-[#252A24] bg-[#191C19] divide-y divide-[#252A24] shadow-2xs overflow-hidden">
          {items.map((item) => (
            <div
              key={item.id}
              className={`flex items-start justify-between gap-4 px-5 py-4 ${
                !item.read_at ? 'bg-[#FB7B52]/20' : ''
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  {!item.read_at && <span className="h-2 w-2 rounded-full bg-[#E35252]" />}
                  <h3 className="text-sm font-semibold text-[#F4F7F4]">{item.title}</h3>
                  <span className="text-xs text-[#6E776D]">{formatDateTime(item.created_at)}</span>
                </div>
                <p className="mt-1 text-sm text-[#9BA39A]">{item.message}</p>
                {item.link && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!item.read_at) markRead.mutate(item.id);
                      navigate(item.link);
                    }}
                    className="mt-2 text-xs font-medium text-[#C93D3D] hover:text-[#C93D3D]"
                  >
                    Open related view →
                  </button>
                )}
              </div>
              {!item.read_at && (
                <button
                  type="button"
                  onClick={() => markRead.mutate(item.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#252A24] bg-[#191C19] px-2.5 py-1 text-xs font-medium text-[#9BA39A] hover:bg-[#101110]/70"
                >
                  <Check className="h-3.5 w-3.5" />
                  Read
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
