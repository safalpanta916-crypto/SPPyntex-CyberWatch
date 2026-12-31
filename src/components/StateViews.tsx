import { AlertTriangle, Inbox, RefreshCw } from 'lucide-react';

export function LoadingRows({ count = 4 }: { count?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading records">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="h-20 rounded-lg border border-slate-800/70 bg-[#0d1526] animate-pulse"
        />
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="rounded-lg border border-slate-800/80 bg-[#0d1526] px-6 py-12 text-center">
      <Inbox className="mx-auto h-7 w-7 text-slate-500 mb-3" />
      <h3 className="text-base font-semibold text-slate-100">{title}</h3>
      <p className="mt-1.5 text-sm text-slate-400 max-w-md mx-auto">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-5 inline-flex items-center px-4 py-2 text-xs font-medium rounded-md border border-cyan-500/40 text-cyan-200 hover:bg-cyan-500/10 transition-colors whitespace-nowrap"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="rounded-lg border border-rose-500/30 bg-rose-950/25 px-4 py-3.5 flex items-center justify-between gap-4"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="h-4 w-4 text-rose-300 shrink-0 mt-0.5" />
        <p className="text-sm text-rose-100">{message}</p>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-rose-400/40 text-rose-100 hover:bg-rose-500/15 transition-colors whitespace-nowrap shrink-0"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </button>
      )}
    </div>
  );
}
