import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, AlertTriangle, ArrowRight, CheckCircle2, Info, Sparkles } from 'lucide-react';
import { api, errorMessage } from '../api/client';
import { useData } from '../context/DataContext';
import { EmptyState, ErrorState, PageHeader, Spinner } from '../components/ui';
import type { InsightSeverity, InsightsResponse } from '../types';
import { currentMonth, formatMonth } from '../lib/format';

const SEVERITY_STYLE: Record<InsightSeverity, { badge: string; label: string; border: string }> = {
  positive: {
    badge: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    label: 'Positive',
    border: 'border-l-4 border-l-emerald-500',
  },
  info: {
    badge: 'bg-brand-500/10 text-brand-600 dark:text-brand-400',
    label: 'Insight',
    border: 'border-l-4 border-l-brand-500',
  },
  warning: {
    badge: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
    label: 'Watch',
    border: 'border-l-4 border-l-amber-500',
  },
  alert: {
    badge: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
    label: 'Action needed',
    border: 'border-l-4 border-l-rose-500',
  },
};

function SeverityIcon({ s }: { s: InsightSeverity }) {
  if (s === 'positive') return <CheckCircle2 className="h-5 w-5 text-emerald-500" />;
  if (s === 'warning') return <AlertTriangle className="h-5 w-5 text-amber-500" />;
  if (s === 'alert') return <AlertCircle className="h-5 w-5 text-rose-500" />;
  return <Info className="h-5 w-5 text-brand-500" />;
}

export default function Insights() {
  const { version } = useData();
  const [month, setMonth] = useState(currentMonth());
  const [filter, setFilter] = useState<'all' | 'attention' | 'positive'>('all');
  const [data, setData] = useState<InsightsResponse | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    setError('');
    api.get<InsightsResponse>('/insights', { params: { month } })
      .then((r) => setData(r.data))
      .catch((e) => setError(errorMessage(e)));
  }, [month]);

  useEffect(() => { load(); }, [load, version]);

  const filtered = useMemo(() => {
    if (!data) return [];
    if (filter === 'attention') return data.insights.filter((i) => i.severity === 'warning' || i.severity === 'alert');
    if (filter === 'positive') return data.insights.filter((i) => i.severity === 'positive');
    return data.insights;
  }, [data, filter]);

  return (
    <div>
      <PageHeader
        title="Smart Insights"
        subtitle={`Rule-based financial coaching generated from your ${formatMonth(month)} activity.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-xl bg-slate-200/70 p-1 dark:bg-ink-800" role="tablist">
              {([
                ['all', 'All'],
                ['attention', 'Attention'],
                ['positive', 'Positive'],
              ] as const).map(([k, lbl]) => (
                <button key={k} role="tab" aria-selected={filter === k} onClick={() => setFilter(k)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${filter === k ? 'bg-white text-brand-600 shadow dark:bg-ink-600 dark:text-white' : 'muted'}`}>
                  {lbl}
                </button>
              ))}
            </div>
            <input aria-label="Insights month" type="month" className="input !w-auto !py-2" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
          </div>
        }
      />

      {error ? <ErrorState message={error} onRetry={load} /> : !data ? <Spinner /> : filtered.length === 0 ? (
        <div className="card">
          <EmptyState title="No insights in this filter" message="Switch filters or add more transactions and budgets to see personalized recommendations."
            action={<button className="btn-ghost" onClick={() => setFilter('all')}>Show all insights</button>} />
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((item) => {
            const st = SEVERITY_STYLE[item.severity];
            return (
              <article key={item.id} className={`card fade-up flex flex-col justify-between p-5 ${st.border}`}>
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 dark:bg-ink-700">
                        <SeverityIcon s={item.severity} />
                      </div>
                      <div>
                        <span className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${st.badge}`}>
                          {st.label} · {item.category}
                        </span>
                      </div>
                    </div>
                    {item.metric && (
                      <span className="rounded-xl bg-slate-100 px-3 py-1 text-sm font-extrabold dark:bg-ink-700">
                        {item.metric}
                      </span>
                    )}
                  </div>
                  <h3 className="mt-3 text-base font-bold">{item.title}</h3>
                  <p className="muted mt-1.5 text-sm leading-relaxed">{item.message}</p>
                </div>

                {item.action_to && item.action_label && (
                  <div className="mt-4 border-t border-slate-100 pt-3 dark:border-ink-700">
                    <Link to={item.action_to} className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-500 hover:underline">
                      <Sparkles className="h-3.5 w-3.5" /> {item.action_label} <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
