import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, FileBarChart2, FileText } from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import StatusBadge from '../../components/common/StatusBadge';
import { EmptyState, ErrorState, LoadingState } from '../../components/common/StateViews';
import {
  downloadProtectedPdf,
  formatDate,
  formatDateTime,
  getErrorMessage,
  labelize,
} from '../../utils/format';

const REPORT_GUIDE = [
  { type: 'daily', title: 'Daily Work', desc: 'Single-day approved logs & feedback' },
  { type: 'weekly', title: 'Weekly Report', desc: '7-day activity, hours & completed tasks' },
  { type: 'monthly', title: 'Monthly Report', desc: 'Full-month verified summary & hours' },
  { type: 'attendance', title: 'Attendance', desc: 'Check-in/out log & percentage mix' },
  { type: 'project', title: 'Project Progress', desc: 'Task breakdown & project approved logs' },
  { type: 'diary', title: 'Internship Diary', desc: 'Chronological complete verified record' },
];

export default function ReportsPage() {
  const { user } = useAuth();
  const isIntern = user?.role === 'intern';
  const queryClient = useQueryClient();

  const today = new Date().toISOString().slice(0, 10);
  const weekAgo = new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10);

  const [reportType, setReportType] = useState('weekly');
  const [internId, setInternId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [periodStart, setPeriodStart] = useState(weekAgo);
  const [periodEnd, setPeriodEnd] = useState(today);
  const [errorMsg, setErrorMsg] = useState('');
  const [downloadingId, setDownloadingId] = useState(null);

  const { data: reportsList, isLoading, isError, refetch } = useQuery({
    queryKey: ['reports', 'list'],
    queryFn: async () => (await api.get('/reports')).data,
  });

  const { data: weeklyPreview } = useQuery({
    queryKey: ['reports', 'weekly-preview', internId, periodStart, periodEnd],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (internId) params.set('intern_id', internId);
      if (periodStart) params.set('period_start', periodStart);
      if (periodEnd) params.set('period_end', periodEnd);
      return (await api.get(`/reports/weekly?${params.toString()}`)).data;
    },
  });

  const { data: internsData } = useQuery({
    queryKey: ['users', 'report-interns'],
    queryFn: async () => (await api.get('/users?role=intern&page_size=100')).data,
    enabled: !isIntern,
  });

  const { data: projectsData } = useQuery({
    queryKey: ['projects', 'report-projects'],
    queryFn: async () => (await api.get('/projects?page_size=100')).data,
  });

  const generateMutation = useMutation({
    mutationFn: async () =>
      (
        await api.post('/reports/generate', {
          report_type: reportType,
          intern_id: reportType === 'project' ? null : internId || null,
          project_id: reportType === 'project' ? projectId || null : null,
          period_start: periodStart || null,
          period_end: periodEnd || null,
        })
      ).data,
    onSuccess: async (created) => {
      queryClient.invalidateQueries({ queryKey: ['reports'] });
      setErrorMsg('');
      setDownloadingId(created.id);
      try {
        await downloadProtectedPdf(created.id, created.file_name);
      } finally {
        setDownloadingId(null);
      }
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const handleDownload = async (r) => {
    setDownloadingId(r.id);
    try {
      await downloadProtectedPdf(r.id, r.file_name);
    } finally {
      setDownloadingId(null);
    }
  };

  const reports = reportsList || [];
  const interns = internsData?.items || [];
  const projects = projectsData?.items || [];
  const previewEntries = weeklyPreview?.entries || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#F4F7F4]">Reports &amp; Documentation</h1>
        <p className="mt-1 text-sm text-[#9BA39A]">
          Generate structured PDF reports and complete internship diaries from approved worklogs.
        </p>
      </div>

      {/* Quick Report Type Selector */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {REPORT_GUIDE.map((item) => {
          const active = reportType === item.type;
          return (
            <button
              key={item.type}
              type="button"
              onClick={() => setReportType(item.type)}
              className={`rounded-xl border p-3 text-left transition-colors ${
                active
                  ? 'border-[#E35252] bg-[#FB7B52]/25 ring-1 ring-[#E35252]'
                  : 'border-[#252A24] bg-[#191C19] hover:border-[#2F362E]'
              }`}
            >
              <p className={`text-xs font-semibold ${active ? 'text-[#C93D3D]' : 'text-[#F4F7F4]'}`}>
                {item.title}
              </p>
              <p className="mt-0.5 text-[11px] text-[#8F998E] leading-snug">{item.desc}</p>
            </button>
          );
        })}
      </div>

      {/* Report Generator Card */}
      <div className="rounded-xl border border-[#252A24] bg-[#191C19] p-6 shadow-2xs">
        <h2 className="text-sm font-semibold text-[#F4F7F4] mb-4">Generate PDF Report</h2>
        {errorMsg && (
          <p className="mb-4 rounded-lg bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-200 border border-rose-500/40">
            {errorMsg}
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#D2D8D1]">Report Type</label>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#2F362E] bg-[#191C19] px-3 py-2 text-sm"
            >
              <option value="daily">Daily Work Report</option>
              <option value="weekly">Weekly Internship Report</option>
              <option value="monthly">Monthly Internship Report</option>
              <option value="attendance">Attendance Report</option>
              <option value="project">Project Progress Report</option>
              <option value="diary">Complete Internship Diary</option>
            </select>
          </div>

          {reportType === 'project' ? (
            <div>
              <label className="block text-xs font-medium text-[#D2D8D1]">Project</label>
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#2F362E] bg-[#191C19] px-3 py-2 text-sm"
              >
                <option value="">Select project...</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            !isIntern && (
              <div>
                <label className="block text-xs font-medium text-[#D2D8D1]">Intern</label>
                <select
                  value={internId}
                  onChange={(e) => setInternId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#2F362E] bg-[#191C19] px-3 py-2 text-sm"
                >
                  <option value="">Select intern...</option>
                  {interns.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.full_name}
                    </option>
                  ))}
                </select>
              </div>
            )
          )}

          <div>
            <label className="block text-xs font-medium text-[#D2D8D1]">Period Start</label>
            <input
              type="date"
              value={periodStart}
              onChange={(e) => setPeriodStart(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#D2D8D1]">Period End</label>
            <input
              type="date"
              value={periodEnd}
              onChange={(e) => setPeriodEnd(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="button"
            disabled={generateMutation.isPending}
            onClick={() => generateMutation.mutate()}
            className="inline-flex items-center gap-2 rounded-lg bg-[#E35252] px-4 py-2 text-sm font-semibold text-white hover:bg-[#C93D3D] disabled:opacity-60"
          >
            <FileBarChart2 className="h-4 w-4" />
            {generateMutation.isPending ? 'Generating PDF...' : 'Generate & Download PDF'}
          </button>
        </div>
      </div>

      {/* Approved Activity Preview */}
      <div className="rounded-xl border border-[#252A24] bg-[#191C19] p-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="text-sm font-semibold text-[#F4F7F4]">
              Verified Approved Activity Preview
            </h2>
            <p className="text-xs text-[#8F998E]">
              Only supervisor-approved worklogs are included in generated reports ({weeklyPreview?.total_hours ?? 0} hrs across {weeklyPreview?.total_entries ?? 0} entries)
            </p>
          </div>
        </div>

        {previewEntries.length === 0 ? (
          <p className="py-6 text-center text-sm text-[#8F998E]">
            No approved worklogs in this date range yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#252A24] text-xs uppercase text-[#8F998E]">
                <tr>
                  <th className="py-2 pr-3 font-medium">Date</th>
                  {!isIntern && <th className="py-2 px-3 font-medium">Intern</th>}
                  <th className="py-2 px-3 font-medium">Project</th>
                  <th className="py-2 px-3 font-medium">Hours</th>
                  <th className="py-2 pl-3 font-medium">Approved Description</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#252A24]">
                {previewEntries.map((entry) => (
                  <tr key={entry.id}>
                    <td className="py-2.5 pr-3 whitespace-nowrap text-[#D2D8D1]">
                      {formatDate(entry.work_date)}
                    </td>
                    {!isIntern && (
                      <td className="py-2.5 px-3 font-medium text-[#F4F7F4]">
                        {entry.intern_name}
                      </td>
                    )}
                    <td className="py-2.5 px-3 text-[#D2D8D1]">{entry.project_name}</td>
                    <td className="py-2.5 px-3 tabular-nums text-[#D2D8D1]">
                      {entry.hours_spent}h
                    </td>
                    <td className="py-2.5 pl-3 text-[#9BA39A]">{entry.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Generated Report History */}
      <div>
        <h2 className="text-sm font-semibold text-[#F4F7F4] mb-3">Generated PDF Archive</h2>
        {isLoading ? (
          <LoadingState label="Loading report archive..." />
        ) : isError ? (
          <ErrorState onRetry={refetch} />
        ) : reports.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No reports generated yet"
            description="Use the generator above to export a PDF report or internship diary."
          />
        ) : (
          <div className="rounded-xl border border-[#252A24] bg-[#191C19] shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#141714] border-b border-[#252A24] text-xs uppercase text-[#8F998E]">
                  <tr>
                    <th className="px-4 py-3 font-medium">Report Type</th>
                    <th className="px-4 py-3 font-medium">Subject</th>
                    <th className="px-4 py-3 font-medium">Period</th>
                    <th className="px-4 py-3 font-medium">Generated</th>
                    <th className="px-4 py-3 font-medium text-right">Download</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#252A24]">
                  {reports.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-3">
                        <StatusBadge value={r.report_type} />
                        <span className="ml-2 text-xs text-[#9BA39A]">
                          {labelize(r.report_type)} Report
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[#D2D8D1]">
                        {r.subject_user_name || 'Project Report'}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#9BA39A]">
                        {formatDate(r.period_start)} – {formatDate(r.period_end)}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#8F998E]">
                        {formatDateTime(r.generated_at)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          disabled={downloadingId === r.id}
                          onClick={() => handleDownload(r)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#2F362E] bg-[#191C19] px-3 py-1.5 text-xs font-medium text-[#D2D8D1] hover:bg-[#101110]/70"
                        >
                          <Download className="h-3.5 w-3.5 text-[#C93D3D]" />
                          {downloadingId === r.id ? 'Downloading...' : 'PDF'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
