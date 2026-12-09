import { AlertCircle, Inbox, Loader2 } from 'lucide-react';

export function LoadingState({ label = 'Loading data...' }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-[#9BA39A]">
      <Loader2 className="h-6 w-6 animate-spin text-[#B5E853] mb-2.5" />
      <p className="text-sm font-medium">{label}</p>
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#2F362E] bg-[#191C19] px-6 py-12 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#252A24] text-[#B5E853] mb-3">
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="text-sm font-semibold text-[#F4F7F4]">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-[#9BA39A]">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ message = 'Unable to load this section.', onRetry }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-rose-500/30 bg-rose-950/30 px-6 py-10 text-center">
      <AlertCircle className="h-6 w-6 text-rose-400 mb-2" />
      <p className="text-sm font-medium text-rose-200">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 rounded-lg bg-[#252A24] px-3 py-1.5 text-xs font-medium text-rose-200 ring-1 ring-rose-500/40 hover:bg-rose-900/40"
        >
          Try again
        </button>
      )}
    </div>
  );
}
