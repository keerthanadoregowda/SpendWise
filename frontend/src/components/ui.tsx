import { ReactNode } from 'react';
import { AlertCircle, Inbox, Loader2 } from 'lucide-react';

export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-16 muted" role="status">
      <Loader2 className="h-5 w-5 animate-spin" /> <span className="text-sm">{label}</span>
    </div>
  );
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-xl bg-slate-200 dark:bg-ink-700 ${className}`} />;
}

export function EmptyState({ title, message, action }: { title: string; message: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-500/10 text-brand-500"><Inbox className="h-6 w-6" /></div>
      <h3 className="font-semibold">{title}</h3>
      <p className="muted mt-1 max-w-sm text-sm">{message}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="card flex flex-col items-center px-6 py-12 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/10 text-rose-500"><AlertCircle className="h-6 w-6" /></div>
      <h3 className="font-semibold">Couldn’t load this</h3>
      <p className="muted mt-1 max-w-sm text-sm">{message}</p>
      {onRetry && <button className="btn-primary mt-4" onClick={onRetry}>Try again</button>}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
        {subtitle && <p className="muted mt-0.5 text-sm">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function FieldError({ message }: { message?: string }) {
  return message ? <p className="mt-1 text-xs text-rose-500">{message}</p> : null;
}

export function ProgressBar({ percent, status }: { percent: number; status: 'ok' | 'warning' | 'reached' | 'exceeded' }) {
  const color = status === 'exceeded' ? 'bg-rose-500' : status === 'reached' ? 'bg-orange-500' : status === 'warning' ? 'bg-amber-500' : 'bg-gradient-to-r from-brand-500 to-violet-500';
  return (
    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-ink-700" role="progressbar" aria-valuenow={Math.round(percent)} aria-valuemin={0} aria-valuemax={100}>
      <div className={`h-full rounded-full transition-all duration-500 ${color}`} style={{ width: `${Math.min(100, percent)}%` }} />
    </div>
  );
}

export const STATUS_LABEL = { ok: 'On track', warning: 'Nearing limit', reached: 'Limit reached', exceeded: 'Over budget' } as const;
export const STATUS_BADGE = {
  ok: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  warning: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  reached: 'bg-orange-500/10 text-orange-600 dark:text-orange-400',
  exceeded: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
} as const;
