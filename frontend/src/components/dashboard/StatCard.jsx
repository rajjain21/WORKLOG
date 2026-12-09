export default function StatCard({ title, value, subtitle, badge, icon: Icon }) {
  return (
    <div className="group rounded-2xl border border-[#252A24] bg-[#191C19] p-4 flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:border-[#B5E853]/45">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[#9BA39A] leading-snug">{title}</p>
          <p className="mt-1.5 text-2xl sm:text-3xl font-bold tracking-tight text-[#F4F7F4] tabular-nums">
            {value}
          </p>
        </div>
        {Icon && (
          <div className="rounded-xl bg-[#252A24] p-2 text-[#B5E853] shrink-0 transition-transform duration-200 group-hover:scale-105">
            <Icon className="h-4 w-4" />
          </div>
        )}
      </div>
      {(subtitle || badge) && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-1.5 pt-2.5 border-t border-[#252A24]">
          <span className="text-[11px] text-[#8F998E] leading-tight">{subtitle || ''}</span>
          {badge && (
            <span className="rounded-full bg-[#B5E853]/15 px-2 py-0.5 text-[10px] font-semibold text-[#D9F99D] whitespace-nowrap shrink-0">
              {badge}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
