import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CalendarCheck,
  CheckSquare,
  Clock,
  Hourglass,
} from 'lucide-react';
import api from '../../services/api';
import DashboardHero from '../../components/dashboard/DashboardHero';
import StatCard from '../../components/dashboard/StatCard';
import StatusBadge from '../../components/common/StatusBadge';
import { ErrorState, LoadingState } from '../../components/common/StateViews';
import { formatDate, formatDateTime } from '../../utils/format';

export default function InternDashboard() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['dashboard', 'intern'],
    queryFn: async () => (await api.get('/analytics/dashboard')).data,
  });

  if (isLoading) return <LoadingState label="Loading your internship dashboard..." />;
  if (isError) return <ErrorState onRetry={refetch} />;

  const stats = data?.stats || {};
  const weeklyHours = data?.weekly_hours || [];
  const recentFeedback = data?.recent_feedback || [];
  const upcomingDeadlines = data?.upcoming_deadlines || [];

  const taskPct = stats.assigned_tasks
    ? Math.round((stats.completed_tasks / stats.assigned_tasks) * 100)
    : 0;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      <div className="xl:col-span-8 space-y-5">
        <DashboardHero
          label="Total Logged Hours"
          metric={`${stats.logged_hours ?? 0}h`}
          metricHint={`${stats.todays_worklogs ?? 0} logged today • ${stats.attendance_percentage ?? 0}% attendance`}
          gaugePercent={taskPct}
          gaugeLabel="tasks done"
          primaryAction={{ to: '/intern/worklogs/create', label: 'Log Daily Work' }}
          secondaryAction={{ to: '/intern/attendance', label: 'Mark Attendance' }}
        />

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="Assigned Tasks"
            value={stats.assigned_tasks ?? 0}
            subtitle={`${stats.completed_tasks ?? 0} done • ${stats.pending_tasks ?? 0} open`}
            badge="Tasks"
            icon={CheckSquare}
          />
          <StatCard
            title="Logged Hours"
            value={`${stats.logged_hours ?? 0}h`}
            subtitle={`${stats.todays_worklogs ?? 0} entries today`}
            badge="Verified"
            icon={Clock}
          />
          <StatCard
            title="Pending Reviews"
            value={stats.pending_review_count ?? 0}
            subtitle="Awaiting sign-off"
            badge="Queue"
            icon={Hourglass}
          />
          <StatCard
            title="Attendance"
            value={`${stats.attendance_percentage ?? 0}%`}
            subtitle="Recorded days"
            badge="Tracked"
            icon={CalendarCheck}
          />
        </div>

        {/* 7-Day Activity Area Chart + Heatmap Grid */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
          <div className="md:col-span-8 rounded-2xl border border-[#252A24] bg-[#191C19] p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-sm font-semibold text-[#F4F7F4]">7-Day Logged Hours</h2>
                <p className="text-xs text-[#9BA39A]">Daily worklog velocity</p>
              </div>
              <span className="rounded-full bg-[#B5E853] px-3 py-0.5 text-xs font-bold text-[#101110] tabular-nums">
                {weeklyHours.reduce((acc, cur) => acc + (cur.hours || 0), 0)}h this week
              </span>
            </div>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={weeklyHours} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="internLime" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#B5E853" stopOpacity={0.45} />
                      <stop offset="100%" stopColor="#B5E853" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#252A24" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#9BA39A' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#9BA39A' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ stroke: '#B5E853', strokeOpacity: 0.35, strokeWidth: 1.5 }}
                    contentStyle={{
                      backgroundColor: '#101110',
                      borderColor: '#2F362E',
                      borderRadius: '12px',
                      color: '#F4F7F4',
                      fontSize: '12px',
                    }}
                    labelStyle={{ color: '#F4F7F4', fontWeight: 600, marginBottom: '2px' }}
                    itemStyle={{ color: '#B5E853', fontWeight: 600 }}
                    formatter={(val) => [`${val} hrs`, 'Logged']}
                  />
                  <Area
                    type="monotone"
                    dataKey="hours"
                    stroke="#B5E853"
                    strokeWidth={2.5}
                    fill="url(#internLime)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="md:col-span-4 rounded-2xl border border-[#252A24] bg-[#191C19] p-5 flex flex-col justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#F4F7F4]">Weekly Activity</h2>
              <p className="text-xs text-[#9BA39A]">Hours intensity (last 7 days)</p>
            </div>
            <div className="grid grid-cols-7 gap-2 my-4">
              {weeklyHours.map((d) => {
                const hrs = d.hours || 0;
                const bg =
                  hrs >= 6
                    ? 'bg-[#B5E853] text-[#101110]'
                    : hrs >= 3
                    ? 'bg-[#648528] text-[#F4F7F4]'
                    : hrs > 0
                    ? 'bg-[#3C4D1E] text-[#D9F99D]'
                    : 'bg-[#252A24] text-[#6E776D]';
                return (
                  <div
                    key={d.date}
                    title={`${d.date}: ${hrs}h`}
                    className={`aspect-square rounded-lg flex flex-col items-center justify-center text-[10px] font-bold ${bg}`}
                  >
                    <span>{hrs}h</span>
                  </div>
                );
              })}
            </div>
            <Link
              to="/intern/reports"
              className="w-full rounded-xl bg-[#252A24] py-2 text-center text-xs font-semibold text-[#D9F99D] hover:bg-[#2F362E]"
            >
              Generate PDF Diary →
            </Link>
          </div>
        </div>
      </div>

      {/* Right 4 Columns: Upcoming Deadlines + Recent Feedback */}
      <div className="xl:col-span-4 rounded-2xl border border-[#252A24] bg-[#191C19] p-5 space-y-6">
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-[#F4F7F4]">Upcoming Deadlines</h2>
            <Link to="/intern/tasks" className="text-xs font-medium text-[#B5E853] hover:underline">
              All tasks
            </Link>
          </div>
          {upcomingDeadlines.length === 0 ? (
            <p className="py-6 text-xs text-[#9BA39A]">No upcoming deadlines.</p>
          ) : (
            <div className="space-y-2.5">
              {upcomingDeadlines.map((t) => (
                <div
                  key={t.id}
                  className="rounded-xl border border-[#252A24] bg-[#101110]/70 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#F4F7F4] truncate">{t.title}</p>
                    <StatusBadge value={t.priority} />
                  </div>
                  <p className="mt-1 text-[11px] text-[#9BA39A]">
                    {t.project_name} • Due {formatDate(t.due_date)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="border-t border-[#252A24] pt-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#9BA39A]">
              Supervisor Feedback
            </h2>
            <Link to="/intern/feedback" className="text-xs font-medium text-[#B5E853] hover:underline">
              All
            </Link>
          </div>
          {recentFeedback.length === 0 ? (
            <p className="py-4 text-xs text-[#9BA39A]">No feedback recorded yet.</p>
          ) : (
            <div className="space-y-3">
              {recentFeedback.map((fb) => (
                <div key={fb.id} className="rounded-xl border border-[#252A24] bg-[#101110]/60 p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#F4F7F4]">{fb.reviewer_name}</span>
                    <StatusBadge value={fb.action} />
                  </div>
                  <p className="mt-1.5 text-[#9BA39A]">
                    {fb.comment || 'Approved without additional comments.'}
                  </p>
                  <p className="mt-1 text-[10px] text-[#6E776D]">{formatDateTime(fb.created_at)}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
