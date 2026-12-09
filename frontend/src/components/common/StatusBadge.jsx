import { labelize } from '../../utils/format';

const VARIANT_STYLES = {
  // Positive / Completed
  approved: 'bg-[#B5E853]/15 text-[#D9F99D] ring-[#B5E853]/35',
  completed: 'bg-[#B5E853]/15 text-[#D9F99D] ring-[#B5E853]/35',
  active: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30',
  present: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30',

  // In-flight / Queue
  submitted: 'bg-[#B5E853]/15 text-[#B5E853] ring-[#B5E853]/35',
  in_progress: 'bg-sky-500/15 text-sky-300 ring-sky-500/30',
  in_review: 'bg-violet-500/15 text-violet-300 ring-violet-500/30',
  pending: 'bg-amber-500/15 text-amber-300 ring-amber-500/30',
  half_day: 'bg-amber-500/15 text-amber-300 ring-amber-500/30',
  on_hold: 'bg-amber-500/15 text-amber-300 ring-amber-500/30',
  planned: 'bg-sky-500/15 text-sky-300 ring-sky-500/30',
  leave: 'bg-sky-500/15 text-sky-300 ring-sky-500/30',

  // Attention / Danger
  changes_requested: 'bg-orange-500/15 text-orange-300 ring-orange-500/30',
  blocked: 'bg-rose-500/15 text-rose-300 ring-rose-500/30',
  rejected: 'bg-rose-500/15 text-rose-300 ring-rose-500/30',
  absent: 'bg-rose-500/15 text-rose-300 ring-rose-500/30',
  terminated: 'bg-rose-500/15 text-rose-300 ring-rose-500/30',

  // Neutral
  draft: 'bg-[#252A24] text-[#C5CCC4] ring-[#3A4139]',
  todo: 'bg-[#252A24] text-[#C5CCC4] ring-[#3A4139]',
  archived: 'bg-[#252A24] text-[#8F998E] ring-[#3A4139]',
  inactive: 'bg-[#252A24] text-[#8F998E] ring-[#3A4139]',

  // Priorities
  low: 'bg-[#252A24] text-[#9BA39A] ring-[#3A4139]',
  medium: 'bg-sky-500/15 text-sky-300 ring-sky-500/30',
  high: 'bg-orange-500/15 text-orange-300 ring-orange-500/30',
  urgent: 'bg-rose-500/15 text-rose-300 ring-rose-500/30',

  // Roles
  admin: 'bg-[#B5E853] text-[#101110] ring-[#B5E853]/40 font-semibold',
  supervisor: 'bg-[#D9F99D]/15 text-[#D9F99D] ring-[#B5E853]/30',
  intern: 'bg-[#252A24] text-[#D9F99D] ring-[#3A4139]',
};

export default function StatusBadge({ value, className = '' }) {
  const key = String(value || '').toLowerCase();
  const styles = VARIANT_STYLES[key] || 'bg-[#252A24] text-[#C5CCC4] ring-[#3A4139]';

  return (
    <span
      className={`inline-flex items-center whitespace-nowrap shrink-0 rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${styles} ${className}`}
    >
      {labelize(key)}
    </span>
  );
}
