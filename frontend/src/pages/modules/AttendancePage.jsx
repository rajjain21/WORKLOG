import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarCheck, Plus } from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import Modal from '../../components/common/Modal';
import StatusBadge from '../../components/common/StatusBadge';
import StatCard from '../../components/dashboard/StatCard';
import { EmptyState, ErrorState, LoadingState } from '../../components/common/StateViews';
import { formatDate, getErrorMessage } from '../../utils/format';

const STATUS_DOT = {
  present: 'bg-emerald-500',
  half_day: 'bg-amber-500',
  absent: 'bg-rose-500',
  leave: 'bg-sky-500',
};

export default function AttendancePage() {
  const { user } = useAuth();
  const isIntern = user?.role === 'intern';
  const queryClient = useQueryClient();

  const today = new Date();
  const [monthStr, setMonthStr] = useState(
    `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`
  );
  const [selectedUserId, setSelectedUserId] = useState('');
  const [markOpen, setMarkOpen] = useState(false);

  const [attDate, setAttDate] = useState(today.toISOString().slice(0, 10));
  const [attStatus, setAttStatus] = useState('present');
  const [checkIn, setCheckIn] = useState('09:30');
  const [checkOut, setCheckOut] = useState('18:00');
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [year, month] = monthStr.split('-').map(Number);
  const dateFrom = `${year}-${String(month).padStart(2, '0')}-01`;
  const lastDay = new Date(year, month, 0).getDate();
  const dateTo = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['attendance', { dateFrom, dateTo, selectedUserId }],
    queryFn: async () => {
      const params = new URLSearchParams({ date_from: dateFrom, date_to: dateTo, page_size: '31' });
      if (selectedUserId) params.set('user_id', selectedUserId);
      return (await api.get(`/attendance?${params.toString()}`)).data;
    },
  });

  const { data: summary } = useQuery({
    queryKey: ['attendance-summary', { dateFrom, dateTo, selectedUserId }],
    queryFn: async () => {
      const params = new URLSearchParams({ date_from: dateFrom, date_to: dateTo });
      if (selectedUserId) params.set('user_id', selectedUserId);
      return (await api.get(`/attendance/summary?${params.toString()}`)).data;
    },
  });

  const { data: internsData } = useQuery({
    queryKey: ['users', 'attendance-interns'],
    queryFn: async () => (await api.get('/users?role=intern&page_size=100')).data,
    enabled: !isIntern,
  });

  const markMutation = useMutation({
    mutationFn: async () =>
      (
        await api.post('/attendance', {
          attendance_date: attDate,
          status: attStatus,
          check_in: attStatus === 'absent' || attStatus === 'leave' ? null : `${checkIn}:00`,
          check_out: attStatus === 'absent' || attStatus === 'leave' ? null : `${checkOut}:00`,
          notes: notes || null,
        })
      ).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['attendance'] });
      queryClient.invalidateQueries({ queryKey: ['attendance-summary'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setMarkOpen(false);
      setNotes('');
      setErrorMsg('');
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const records = data?.items || [];
  const interns = internsData?.items || [];

  const calendarDays = useMemo(() => {
    const firstWeekday = new Date(year, month - 1, 1).getDay();
    const cells = [];
    for (let i = 0; i < firstWeekday; i += 1) cells.push(null);
    for (let day = 1; day <= lastDay; day += 1) {
      const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const match = records.find((r) => r.attendance_date === iso);
      cells.push({ day, iso, record: match });
    }
    return cells;
  }, [year, month, lastDay, records]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#F4F7F4]">Attendance Management</h1>
          <p className="mt-1 text-sm text-[#9BA39A]">
            Track daily check-ins, monthly attendance calendars, and attendance percentage.
          </p>
        </div>
        {isIntern && (
          <button
            type="button"
            onClick={() => {
              setErrorMsg('');
              setMarkOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#E35252] px-4 py-2 text-sm font-semibold text-white hover:bg-[#C93D3D]"
          >
            <Plus className="h-4 w-4" />
            Mark Attendance
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Attendance %"
          value={`${summary?.attendance_percentage ?? 0}%`}
          icon={CalendarCheck}
          accent="indigo"
        />
        <StatCard title="Present Days" value={summary?.present_days ?? 0} accent="emerald" />
        <StatCard title="Half Days" value={summary?.half_days ?? 0} accent="amber" />
        <StatCard
          title="Absent / Leave"
          value={`${summary?.absent_days ?? 0} / ${summary?.leave_days ?? 0}`}
          accent="rose"
        />
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#252A24] bg-[#191C19] p-4">
        <div>
          <label className="text-xs font-medium text-[#8F998E] mr-2">Month</label>
          <input
            type="month"
            value={monthStr}
            onChange={(e) => setMonthStr(e.target.value)}
            className="rounded-lg border border-[#2F362E] px-3 py-1.5 text-sm"
          />
        </div>
        {!isIntern && (
          <div>
            <label className="text-xs font-medium text-[#8F998E] mr-2">Intern</label>
            <select
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
              className="rounded-lg border border-[#2F362E] bg-[#191C19] px-3 py-1.5 text-sm"
            >
              <option value="">All Interns</option>
              {interns.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.full_name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Calendar grid */}
      {(isIntern || selectedUserId) && (
        <div className="rounded-xl border border-[#252A24] bg-[#191C19] p-5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 className="text-sm font-semibold text-[#F4F7F4]">Monthly Attendance Calendar</h2>
            <div className="flex items-center gap-3 text-xs text-[#9BA39A]">
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Present
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Half Day
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> Absent
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-sky-500" /> Leave
              </span>
            </div>
          </div>
          <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-medium text-[#8F998E] mb-2">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {calendarDays.map((cell, idx) =>
              !cell ? (
                <div key={`empty-${idx}`} className="h-14 rounded-lg bg-[#141714]" />
              ) : (
                <div
                  key={cell.iso}
                  className="h-14 rounded-lg border border-[#252A24] p-1.5 flex flex-col justify-between bg-[#191C19]"
                >
                  <span className="text-xs font-medium text-[#D2D8D1]">{cell.day}</span>
                  {cell.record && (
                    <div className="flex items-center gap-1">
                      <span
                        className={`h-2 w-2 rounded-full ${
                          STATUS_DOT[cell.record.status] || 'bg-slate-400'
                        }`}
                      />
                      <span className="text-[10px] text-[#9BA39A] truncate capitalize">
                        {cell.record.status.replace('_', ' ')}
                      </span>
                    </div>
                  )}
                </div>
              )
            )}
          </div>
        </div>
      )}

      {isLoading ? (
        <LoadingState label="Loading attendance logs..." />
      ) : isError ? (
        <ErrorState onRetry={refetch} />
      ) : records.length === 0 ? (
        <EmptyState
          icon={CalendarCheck}
          title="No attendance records for this month"
          description="Attendance entries marked by interns will appear here."
        />
      ) : (
        <div className="rounded-xl border border-[#252A24] bg-[#191C19] shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#141714] border-b border-[#252A24] text-xs uppercase text-[#8F998E]">
                <tr>
                  <th className="px-4 py-3 font-medium">Date</th>
                  {!isIntern && <th className="px-4 py-3 font-medium">Intern</th>}
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Check In</th>
                  <th className="px-4 py-3 font-medium">Check Out</th>
                  <th className="px-4 py-3 font-medium">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#252A24]">
                {records.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-medium text-[#F4F7F4]">
                      {formatDate(r.attendance_date)}
                    </td>
                    {!isIntern && (
                      <td className="px-4 py-3 text-[#D2D8D1]">{r.user_name || 'Intern'}</td>
                    )}
                    <td className="px-4 py-3">
                      <StatusBadge value={r.status} />
                    </td>
                    <td className="px-4 py-3 text-[#9BA39A] tabular-nums">
                      {r.check_in ? r.check_in.slice(0, 5) : '—'}
                    </td>
                    <td className="px-4 py-3 text-[#9BA39A] tabular-nums">
                      {r.check_out ? r.check_out.slice(0, 5) : '—'}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#8F998E]">{r.notes || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={markOpen} onClose={() => setMarkOpen(false)} title="Mark Daily Attendance">
        {errorMsg && (
          <p className="mb-3 rounded-lg bg-rose-950/40 px-3 py-2 text-xs text-rose-200 border border-rose-500/40">
            {errorMsg}
          </p>
        )}
        <div className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#D2D8D1]">Date</label>
              <input
                type="date"
                value={attDate}
                onChange={(e) => setAttDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#D2D8D1]">Status</label>
              <select
                value={attStatus}
                onChange={(e) => setAttStatus(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
              >
                <option value="present">Present</option>
                <option value="half_day">Half Day</option>
                <option value="absent">Absent</option>
                <option value="leave">Leave</option>
              </select>
            </div>
          </div>

          {(attStatus === 'present' || attStatus === 'half_day') && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#D2D8D1]">Check In</label>
                <input
                  type="time"
                  value={checkIn}
                  onChange={(e) => setCheckIn(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#D2D8D1]">Check Out</label>
                <input
                  type="time"
                  value={checkOut}
                  onChange={(e) => setCheckOut(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#D2D8D1]">Notes (Optional)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Remote sprint sync"
              className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setMarkOpen(false)}
              className="rounded-lg border border-[#2F362E] px-3.5 py-2 text-sm font-medium text-[#D2D8D1]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={markMutation.isPending}
              onClick={() => markMutation.mutate()}
              className="rounded-lg bg-[#E35252] px-4 py-2 text-sm font-semibold text-white hover:bg-[#C93D3D]"
            >
              {markMutation.isPending ? 'Saving...' : 'Save Attendance'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
