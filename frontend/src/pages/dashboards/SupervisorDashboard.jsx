import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  CalendarCheck,
  CheckSquare,
  ClipboardCheck,
  Users,
} from 'lucide-react';
import api from '../../services/api';
import DashboardHero from '../../components/dashboard/DashboardHero';
import StatCard from '../../components/dashboard/StatCard';
import StatusBadge from '../../components/common/StatusBadge';
import { ErrorState, LoadingState } from '../../components/common/StateViews';
import { formatDate } from '../../utils/format';

export default function SupervisorDashboard() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['dashboard', 'supervisor'],
    queryFn: async () => (await api.get('/analytics/dashboard')).data,
  });

  if (isLoading) return <LoadingState label="Loading supervisor workspace..." />;
  if (isError) return <ErrorState onRetry={refetch} />;

  const stats = data?.stats || {};
  const recentReports = data?.recent_reports || [];
  const internProgress = data?.intern_progress || [];

  const totalAssignedTasks = internProgress.reduce((acc, i) => acc + (i.total_tasks || 0), 0);
  const totalDoneTasks = internProgress.reduce((acc, i) => acc + (i.completed_tasks || 0), 0);
  const completionPct = totalAssignedTasks
    ? Math.round((totalDoneTasks / totalAssignedTasks) * 100)
    : 0;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      <div className="xl:col-span-8 space-y-5">
        <DashboardHero
          label="Pending Worklog Reviews"
          metric={stats.pending_reviews ?? 0}
          metricHint={`${stats.assigned_interns ?? 0} interns • ${stats.assigned_projects ?? 0} projects`}
          gaugePercent={completionPct}
          gaugeLabel="tasks done"
          primaryAction={{ to: '/supervisor/reviews', label: 'Open Review Queue' }}
          secondaryAction={{ to: '/supervisor/tasks', label: '+ Assign Task' }}
        />

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="Assigned Interns"
            value={stats.assigned_interns ?? 0}
            subtitle={`${stats.assigned_projects ?? 0} projects`}
            badge="Cohort"
            icon={Users}
          />
          <StatCard
            title="Assigned Tasks"
            value={stats.total_tasks ?? 0}
            subtitle={`${stats.overdue_tasks ?? 0} overdue`}
            badge={stats.overdue_tasks > 0 ? 'Overdue' : 'On Track'}
            icon={stats.overdue_tasks > 0 ? AlertTriangle : CheckSquare}
          />
          <StatCard
            title="Pending Reviews"
            value={stats.pending_reviews ?? 0}
            subtitle="Awaiting feedback"
            badge="Queue"
            icon={ClipboardCheck}
          />
          <StatCard
            title="Team Attendance"
            value={`${stats.attendance_percentage ?? 0}%`}
            subtitle="30-day average"
            badge="30d"
            icon={CalendarCheck}
          />
        </div>

        <div className="rounded-2xl border border-[#252A24] bg-[#191C19] p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-[#F4F7F4]">Intern Approved Hours</h2>
              <p className="text-xs text-[#9BA39A]">Verified hours across assigned interns</p>
            </div>
            <Link
              to="/supervisor/reports"
              className="rounded-full bg-[#B5E853] px-3 py-1 text-xs font-bold text-[#101110]"
            >
              Export PDF
            </Link>
          </div>
          {internProgress.length === 0 ? (
            <p className="py-12 text-center text-sm text-[#9BA39A]">No assigned interns yet.</p>
          ) : (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={internProgress} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#252A24" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#9BA39A' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#9BA39A' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: 'rgba(181, 232, 83, 0.08)' }}
                    contentStyle={{
                      backgroundColor: '#101110',
                      borderColor: '#2F362E',
                      borderRadius: '12px',
                      color: '#F4F7F4',
                      fontSize: '12px',
                    }}
                    labelStyle={{ color: '#F4F7F4', fontWeight: 600, marginBottom: '2px' }}
                    itemStyle={{ color: '#B5E853', fontWeight: 600 }}
                  />
                  <Bar dataKey="approved_hours" name="Approved Hours" radius={[8, 8, 4, 4]} maxBarSize={42}>
                    {internProgress.map((entry, idx) => (
                      <Cell key={entry.id} fill={idx === 0 ? '#B5E853' : '#648528'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Right 4 Columns: Team Progress + Recent Submissions */}
      <div className="xl:col-span-4 rounded-2xl border border-[#252A24] bg-[#191C19] p-5 space-y-6">
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-[#F4F7F4]">My Interns</h2>
            <Link to="/supervisor/interns" className="text-xs font-medium text-[#B5E853] hover:underline">
              View all
            </Link>
          </div>
          <div className="space-y-2.5">
            {internProgress.map((item) => {
              const pct = item.total_tasks
                ? Math.round((item.completed_tasks / item.total_tasks) * 100)
                : 0;
              return (
                <div
                  key={item.id}
                  className="rounded-xl border border-[#252A24] bg-[#101110]/70 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#F4F7F4]">{item.name}</span>
                    <span className="text-xs font-bold text-[#B5E853] tabular-nums">{pct}%</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#9BA39A]">
                    {item.completed_tasks}/{item.total_tasks} tasks • {item.approved_hours}h approved
                  </p>
                  <div className="mt-2 h-1.5 w-full rounded-full bg-[#252A24] overflow-hidden">
                    <div className="h-full rounded-full bg-[#B5E853]" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="border-t border-[#252A24] pt-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#9BA39A]">
              Recent Submissions
            </h2>
            <Link to="/supervisor/reviews" className="text-xs font-medium text-[#B5E853] hover:underline">
              Review
            </Link>
          </div>
          {recentReports.length === 0 ? (
            <p className="py-4 text-xs text-[#9BA39A]">No worklogs submitted yet.</p>
          ) : (
            <div className="space-y-2.5">
              {recentReports.map((r) => (
                <div key={r.id} className="flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-[#F4F7F4] truncate">{r.intern_name}</p>
                    <p className="text-[11px] text-[#9BA39A] truncate">
                      {r.project_name} • {formatDate(r.work_date)} • {r.hours_spent}h
                    </p>
                  </div>
                  <StatusBadge value={r.status} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
