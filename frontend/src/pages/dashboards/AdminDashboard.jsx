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
  Activity,
  CalendarCheck,
  ClipboardList,
  FolderKanban,
  Users,
} from 'lucide-react';
import api from '../../services/api';
import DashboardHero from '../../components/dashboard/DashboardHero';
import StatCard from '../../components/dashboard/StatCard';
import StatusBadge from '../../components/common/StatusBadge';
import { ErrorState, LoadingState } from '../../components/common/StateViews';
import { formatDateTime, labelize } from '../../utils/format';

const CHART_TOOLTIP_PROPS = {
  cursor: { stroke: '#B5E853', strokeOpacity: 0.35, strokeWidth: 1.5 },
  contentStyle: {
    backgroundColor: '#101110',
    borderColor: '#2F362E',
    borderRadius: '12px',
    color: '#F4F7F4',
    fontSize: '12px',
  },
  labelStyle: { color: '#F4F7F4', fontWeight: 600, marginBottom: '2px' },
  itemStyle: { color: '#B5E853', fontWeight: 600 },
};

function SemiGauge({ percent = 0, label, subtext }) {
  const pct = Math.max(0, Math.min(100, Number(percent) || 0));
  const arcLen = Math.PI * 56;
  const dashOffset = arcLen - (pct / 100) * arcLen;

  return (
    <div className="flex flex-col items-center justify-center py-2">
      <svg className="w-40 h-24 overflow-visible" viewBox="0 0 140 80">
        <path
          d="M 14 70 A 56 56 0 0 1 126 70"
          fill="none"
          stroke="#252A24"
          strokeWidth="12"
          strokeLinecap="round"
        />
        <path
          d="M 14 70 A 56 56 0 0 1 126 70"
          fill="none"
          stroke="#B5E853"
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={arcLen}
          strokeDashoffset={dashOffset}
        />
      </svg>
      <div className="-mt-8 text-center">
        <p className="text-3xl font-extrabold text-[#F4F7F4] tabular-nums">{pct}%</p>
        <p className="text-xs text-[#9BA39A] mt-0.5">{label}</p>
        {subtext && <p className="text-[11px] text-[#D9F99D] mt-1">{subtext}</p>}
      </div>
    </div>
  );
}

export default function AdminDashboard() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['dashboard', 'admin'],
    queryFn: async () => (await api.get('/analytics/dashboard')).data,
  });

  if (isLoading) return <LoadingState label="Loading workspace analytics..." />;
  if (isError) return <ErrorState onRetry={refetch} />;

  const stats = data?.stats || {};
  const projectProgress = (data?.project_progress || []).map((p) => ({
    ...p,
    shortName: p.name.length > 14 ? `${p.name.slice(0, 13)}…` : p.name,
  }));
  const internActivity = data?.intern_activity || [];
  const recentActivities = data?.recent_activities || [];
  const att = data?.attendance_breakdown || {};

  const taskPct = stats.total_tasks
    ? Math.round((stats.completed_tasks / stats.total_tasks) * 100)
    : 0;

  const attendanceBreakdown = [
    { label: 'Present', value: att.present || 0, color: 'bg-[#B5E853] text-[#101110]' },
    { label: 'Half Day', value: att.half_day || 0, color: 'bg-[#D9F99D]/25 text-[#D9F99D]' },
    { label: 'Leave', value: att.leave || 0, color: 'bg-sky-500/20 text-sky-300' },
    { label: 'Absent', value: att.absent || 0, color: 'bg-rose-500/20 text-rose-300' },
  ];

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      {/* Left 8 Columns */}
      <div className="xl:col-span-8 space-y-5">
        <DashboardHero
          label="Tasks Completed Across Cohort"
          metric={`${stats.completed_tasks ?? 0} / ${stats.total_tasks ?? 0}`}
          metricHint={`${stats.active_projects ?? 0} active projects • ${stats.total_interns ?? 0} interns`}
          gaugePercent={taskPct}
          gaugeLabel="tasks done"
          primaryAction={{ to: '/admin/projects', label: 'Manage Projects' }}
          secondaryAction={{ to: '/admin/users', label: 'Manage Users' }}
        />

        {/* Middle Bento Row */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
          <div className="md:col-span-7 rounded-2xl border border-[#252A24] bg-[#191C19] p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-sm font-semibold text-[#F4F7F4]">Project Progress</h2>
                <p className="text-xs text-[#9BA39A]">Completion % per active project</p>
              </div>
              <Link
                to="/admin/projects"
                className="rounded-full bg-[#B5E853] px-2.5 py-0.5 text-[11px] font-bold text-[#101110]"
              >
                {projectProgress.length} Projects
              </Link>
            </div>
            {projectProgress.length === 0 ? (
              <p className="py-12 text-center text-sm text-[#9BA39A]">No projects yet.</p>
            ) : (
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={projectProgress} margin={{ top: 8, right: 16, left: -18, bottom: 0 }}>
                    <defs>
                      <linearGradient id="limeArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#B5E853" stopOpacity={0.45} />
                        <stop offset="100%" stopColor="#B5E853" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#252A24" vertical={false} />
                    <XAxis
                      dataKey="shortName"
                      interval={0}
                      tick={{ fontSize: 10, fill: '#9BA39A' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[0, 100]}
                      tick={{ fontSize: 11, fill: '#9BA39A' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      {...CHART_TOOLTIP_PROPS}
                      labelFormatter={(_, payload) => payload?.[0]?.payload?.name || ''}
                      formatter={(val) => [`${val}%`, 'Completion']}
                    />
                    <Area
                      type="monotone"
                      dataKey="progress"
                      stroke="#B5E853"
                      strokeWidth={2.5}
                      fill="url(#limeArea)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="md:col-span-5 rounded-2xl border border-[#252A24] bg-[#191C19] p-5 flex flex-col justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#F4F7F4]">Attendance Rate</h2>
              <p className="text-xs text-[#9BA39A]">Last 30 days cohort score</p>
            </div>
            <SemiGauge
              percent={stats.attendance_percentage ?? 0}
              label="Attendance verified"
              subtext={`${att.present || 0} present • ${att.half_day || 0} half day`}
            />
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#252A24]">
              {attendanceBreakdown.map((item) => (
                <div
                  key={item.label}
                  className="flex items-center justify-between rounded-xl bg-[#101110]/70 px-2.5 py-1.5 text-xs"
                >
                  <span className="text-[#9BA39A]">{item.label}</span>
                  <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${item.color}`}>
                    {item.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Bottom 4 KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="Total Interns"
            value={stats.total_interns ?? 0}
            subtitle={`${stats.active_supervisors ?? 0} supervisors`}
            badge="Active"
            icon={Users}
          />
          <StatCard
            title="Active Projects"
            value={stats.active_projects ?? 0}
            subtitle="Running tracks"
            badge="Live"
            icon={FolderKanban}
          />
          <StatCard
            title="Pending Reviews"
            value={stats.pending_worklogs ?? 0}
            subtitle={`${stats.pending_leaves ?? 0} leave pending`}
            badge="Queue"
            icon={ClipboardList}
          />
          <StatCard
            title="Attendance"
            value={`${stats.attendance_percentage ?? 0}%`}
            subtitle="30-day average"
            badge="Verified"
            icon={CalendarCheck}
          />
        </div>
      </div>

      {/* Right 4 Columns: Active Interns + Live Activity Feed */}
      <div className="xl:col-span-4 rounded-2xl border border-[#252A24] bg-[#191C19] p-5 flex flex-col justify-between gap-6">
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-[#F4F7F4]">Active Interns</h2>
            <Link to="/admin/users" className="text-xs font-medium text-[#B5E853] hover:underline">
              View all
            </Link>
          </div>
          {internActivity.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#9BA39A]">No active interns found.</p>
          ) : (
            <div className="space-y-2.5">
              {internActivity.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#252A24] bg-[#101110]/70 px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#B5E853] text-xs font-bold text-[#101110]">
                      {item.name
                        .split(' ')
                        .slice(0, 2)
                        .map((n) => n[0])
                        .join('')}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#F4F7F4] truncate">{item.name}</p>
                      <p className="text-[11px] text-[#9BA39A] truncate">{item.department}</p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="inline-flex items-center gap-1 text-[11px] font-medium text-[#B5E853]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#B5E853]" />
                      <span>Active</span>
                    </div>
                    <p className="text-[11px] text-[#9BA39A] tabular-nums">
                      {item.approved_hours}h • {item.total_worklogs} logs
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="border-t border-[#252A24] pt-4">
          <div className="flex items-center gap-2 mb-3">
            <Activity className="h-4 w-4 text-[#B5E853]" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#9BA39A]">
              Live Activity
            </h2>
          </div>
          {recentActivities.length === 0 ? (
            <p className="py-4 text-xs text-[#9BA39A]">No recent activity.</p>
          ) : (
            <ul className="space-y-2.5">
              {recentActivities.slice(0, 6).map((act) => (
                <li key={act.id} className="flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0 truncate">
                    <span className="font-semibold text-[#D9F99D]">{act.actor_name}</span>{' '}
                    <span className="text-[#D2D8D1]">{labelize(act.action.replace('.', ' '))}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <StatusBadge value={act.entity_type} />
                    <span className="text-[10px] text-[#8F998E] whitespace-nowrap">
                      {formatDateTime(act.created_at)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
