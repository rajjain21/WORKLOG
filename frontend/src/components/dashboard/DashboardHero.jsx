import { Link } from 'react-router-dom';
import { ArrowRight, Sparkles } from 'lucide-react';
import bentoAbstract from '../../assets/bento-abstract.jpg';

export default function DashboardHero({
  label,
  metric,
  metricHint,
  gaugePercent = 0,
  gaugeLabel = 'goal',
  primaryAction,
  secondaryAction,
}) {
  const pct = Math.max(0, Math.min(100, Math.round(Number(gaugePercent) || 0)));
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (pct / 100) * circumference;

  return (
    <div className="relative overflow-hidden rounded-2xl bg-[#B5E853] p-6 sm:p-7 text-[#101110] shadow-lg">
      {/* Subtle 3D geometric texture & concentric ring accent */}
      <img
        src={bentoAbstract}
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-15 mix-blend-multiply"
      />
      <div className="pointer-events-none absolute -right-12 -bottom-16 h-64 w-64 rounded-full border border-[#101110]/10" />
      <div className="pointer-events-none absolute -right-4 -bottom-8 h-44 w-44 rounded-full border border-[#101110]/10" />

      <div className="relative flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#101110]/75">
            <Sparkles className="h-3.5 w-3.5" />
            <span>{label}</span>
          </div>
          <div className="mt-2 flex flex-wrap items-baseline gap-3">
            <span className="text-4xl sm:text-5xl font-extrabold tracking-tight tabular-nums text-[#101110]">
              {metric}
            </span>
            {metricHint && (
              <span className="inline-flex items-center rounded-full bg-[#101110]/10 px-2.5 py-0.5 text-xs font-semibold text-[#101110]">
                {metricHint}
              </span>
            )}
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            {primaryAction && (
              <Link
                to={primaryAction.to}
                className="inline-flex items-center gap-2 rounded-full bg-[#101110] px-4 py-2 text-xs sm:text-sm font-semibold text-[#B5E853] hover:bg-[#191C19] transition-colors"
              >
                <span>{primaryAction.label}</span>
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#B5E853] text-[#101110]">
                  <ArrowRight className="h-3 w-3" />
                </span>
              </Link>
            )}
            {secondaryAction && (
              <Link
                to={secondaryAction.to}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#101110]/25 bg-[#D9F99D]/40 px-4 py-2 text-xs sm:text-sm font-semibold text-[#101110] hover:bg-[#D9F99D]/70 transition-colors"
              >
                {secondaryAction.label}
              </Link>
            )}
          </div>
        </div>

        {/* Circular Progress Ring */}
        <div className="relative flex h-24 w-24 shrink-0 items-center justify-center self-start sm:self-center">
          <svg className="h-24 w-24 -rotate-90" viewBox="0 0 96 96">
            <circle
              cx="48"
              cy="48"
              r={radius}
              fill="none"
              stroke="rgba(16, 17, 16, 0.14)"
              strokeWidth="8"
            />
            <circle
              cx="48"
              cy="48"
              r={radius}
              fill="none"
              stroke="#101110"
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={offset}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-lg font-extrabold leading-none text-[#101110] tabular-nums">
              {pct}%
            </span>
            <span className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#101110]/70">
              {gaugeLabel}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
