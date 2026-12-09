import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck } from 'lucide-react';
import api from '../../services/api';
import { formatDateTime } from '../../utils/format';

export default function NotificationDropdown() {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data } = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => (await api.get('/notifications?limit=15')).data,
    refetchInterval: 30000,
  });

  const markReadMutation = useMutation({
    mutationFn: async (id) => api.patch(`/notifications/${id}/read`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const markAllMutation = useMutation({
    mutationFn: async () => api.post('/notifications/read-all'),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const items = data?.items || [];
  const unreadCount = data?.unread_count || 0;

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="relative rounded-xl border border-[#252A24] bg-[#191C19] p-2 text-[#C7CFC6] hover:border-[#B5E853]/50 hover:text-[#B5E853] transition-colors"
        aria-label="Notifications"
      >
        <Bell className="h-4.5 w-4.5" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#B5E853] px-1 text-[10px] font-bold text-[#101110]">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl border border-[#2F362E] bg-[#191C19] shadow-2xl z-40 overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#252A24] px-4 py-3">
            <span className="text-sm font-semibold text-[#F4F7F4]">Notifications</span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => markAllMutation.mutate()}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#B5E853] hover:text-[#D9F99D]"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-[#252A24]">
            {items.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-[#9BA39A]">
                No notifications yet.
              </p>
            ) : (
              items.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    if (!n.read_at) markReadMutation.mutate(n.id);
                    setOpen(false);
                    if (n.link) navigate(n.link);
                  }}
                  className={`w-full text-left px-4 py-3 transition-colors hover:bg-[#252A24]/70 ${
                    !n.read_at ? 'bg-[#B5E853]/10' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-semibold text-[#F4F7F4]">{n.title}</p>
                    {!n.read_at && (
                      <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#B5E853]" />
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-[#9BA39A] line-clamp-2">{n.message}</p>
                  <p className="mt-1 text-[11px] text-[#6E776D]">{formatDateTime(n.created_at)}</p>
                </button>
              ))
            )}
          </div>

          <div className="border-t border-[#252A24] bg-[#141714] px-4 py-2.5 text-center">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                navigate('/notifications');
              }}
              className="text-xs font-medium text-[#B5E853] hover:text-[#D9F99D]"
            >
              View all notifications
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
