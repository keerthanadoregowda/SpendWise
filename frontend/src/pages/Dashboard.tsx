import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { ArrowDownRight, ArrowUpRight, PiggyBank, Plus, Sparkles, Target, Wallet } from 'lucide-react';
import { api, errorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import StatCard from '../components/StatCard';
import { EmptyState, ErrorState, PageHeader, ProgressBar, Skeleton, STATUS_BADGE, STATUS_LABEL } from '../components/ui';
import type { Insight, InsightsResponse, SavingsGoal, Summary } from '../types';
import { CHART_COLORS, MONTH_NAMES, formatCompact, formatDate, formatMoney, formatMonth, num, toISODate } from '../lib/format';

type Mode = 'month' | 'year' | 'custom';
const tooltipStyle = { background: 'var(--tooltip-bg)', border: '1px solid var(--tooltip-border)', borderRadius: 12, fontSize: 12 };

export default function Dashboard() {
  const { user } = useAuth();
  const { version, openTxModal } = useData();
  const cur = user?.currency ?? 'INR';
  const now = new Date();
  const [mode, setMode] = useState<Mode>('month');
  const [month, setMonth] = useState(now.getMonth());
  const [year, setYear] = useState(now.getFullYear());
  const [from, setFrom] = useState(toISODate(new Date(now.getFullYear(), now.getMonth(), 1)));
  const [to, setTo] = useState(toISODate(now));
  const [data, setData] = useState<Summary | null>(null);
  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [insights, setInsights] = useState<Insight[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const range = useMemo(() => {
    if (mode === 'month') return { start: toISODate(new Date(year, month, 1)), end: toISODate(new Date(year, month + 1, 0)) };
    if (mode === 'year') return { start: `${year}-01-01`, end: `${year}-12-31` };
    return { start: from, end: to };
  }, [mode, month, year, from, to]);
  const rangeInvalid = !range.start || !range.end || range.start > range.end;

  const load = useCallback(() => {
    if (rangeInvalid) return;
    setLoading(true); setError('');
    Promise.all([
      api.get<Summary>('/dashboard/summary', { params: { start_date: range.start, end_date: range.end } }),
      api.get<SavingsGoal[]>('/goals').catch(() => ({ data: [] as SavingsGoal[] })),
      api.get<InsightsResponse>('/insights', { params: { month: range.end.slice(0, 7) } }).catch(() => ({ data: { month: '', insights: [] as Insight[] } })),
    ])
      .then(([sumRes, goalsRes, insRes]) => {
        setData(sumRes.data);
        setGoals(goalsRes.data);
        setInsights(insRes.data.insights);
      })
      .catch((e) => setError(errorMessage(e)))
      .finally(() => setLoading(false));
  }, [range.start, range.end, rangeInvalid]);

  // Refetch on filter change and after any add/edit/delete anywhere in the app (version).
  useEffect(() => { load(); }, [load, version]);

  const years = useMemo(() => Array.from({ length: 6 }, (_, i) => now.getFullYear() - i), []);
  const fmt = (n: number) => formatMoney(n, cur);

  const filters = (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex rounded-xl bg-slate-200/70 p-1 dark:bg-ink-800" role="tablist">
        {(['month', 'year', 'custom'] as Mode[]).map((m) => (
          <button key={m} role="tab" aria-selected={mode === m} onClick={() => setMode(m)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition ${mode === m ? 'bg-white text-brand-600 shadow dark:bg-ink-600 dark:text-white' : 'muted'}`}>{m === 'custom' ? 'Date range' : m}</button>
        ))}
      </div>
      {mode === 'month' && (
        <select aria-label="Month" className="input !w-auto !py-2" value={month} onChange={(e) => setMonth(Number(e.target.value))}>
          {MONTH_NAMES.map((n, i) => <option key={n} value={i}>{n}</option>)}
        </select>
      )}
      {mode !== 'custom' && (
        <select aria-label="Year" className="input !w-auto !py-2" value={year} onChange={(e) => setYear(Number(e.target.value))}>
          {years.map((y) => <option key={y}>{y}</option>)}
        </select>
      )}
      {mode === 'custom' && (
        <>
          <input aria-label="From date" type="date" className="input !w-auto !py-2" value={from} onChange={(e) => setFrom(e.target.value)} />
          <span className="muted text-xs">to</span>
          <input aria-label="To date" type="date" className="input !w-auto !py-2" value={to} onChange={(e) => setTo(e.target.value)} />
        </>
      )}
    </div>
  );

  const header = (
    <PageHeader title={`Hello, ${user?.full_name.split(' ')[0] ?? ''} 👋`} subtitle="Here’s your financial overview, calculated live from your transactions." actions={filters} />
  );

  if (rangeInvalid) return <>{header}<ErrorState message="Choose a valid date range (start date must not be after the end date)." /></>;
  if (error && !data) return <>{header}<ErrorState message={error} onRetry={load} /></>;
  if (!data) {
    return (
      <>{header}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-32" />)}</div>
        <div className="mt-4 grid gap-4 lg:grid-cols-3"><Skeleton className="h-80 lg:col-span-2" /><Skeleton className="h-80" /></div>
      </>
    );
  }

  const trend = data.monthly_trend.map((m) => ({ label: m.label, month: m.month, Income: num(m.income), Expenses: num(m.expense) }));
  const donut = data.category_breakdown.map((c) => ({ name: c.name, value: num(c.amount), percent: c.percent }));
  const hasAnyData = data.recent_transactions.length > 0;
  const axisProps = { stroke: 'currentColor', tick: { fill: 'currentColor', fontSize: 12 }, tickLine: false, axisLine: false } as const;

  return (
    <div className={loading ? 'opacity-70 transition-opacity' : 'transition-opacity'}>
      {header}

      {!hasAnyData && (
        <div className="card mb-6"><EmptyState title="No transactions yet" message="Add your first income or expense and your dashboard will come alive."
          action={<button className="btn-primary" onClick={() => openTxModal()}><Plus className="h-4 w-4" /> Add transaction</button>} /></div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total Balance" tone="blue" icon={<Wallet className="h-5 w-5" />} value={num(data.total_balance)} format={fmt} hint="Lifetime: all income − all expenses" />
        <StatCard label="Total Income" tone="green" icon={<ArrowUpRight className="h-5 w-5" />} value={num(data.total_income)} format={fmt} hint="Selected period" />
        <StatCard label="Total Expenses" tone="red" icon={<ArrowDownRight className="h-5 w-5" />} value={num(data.total_expenses)} format={fmt} hint="Selected period" />
        <StatCard label="Net Savings" tone="violet" icon={<PiggyBank className="h-5 w-5" />} value={num(data.net_savings)} format={fmt}
          hint={data.savings_rate === null ? 'Selected period · no income yet' : `Selected period · ${data.savings_rate}% savings rate`} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <section className="card p-5 lg:col-span-2">
          <h2 className="font-bold">Income vs expenses</h2>
          <p className="muted text-xs">Last 6 months ending {formatMonth(data.budget_month)}</p>
          <div className="mt-4 h-72 text-slate-500 dark:text-slate-400">
            <ResponsiveContainer>
              <BarChart data={trend} barGap={4}>
                <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="label" {...axisProps} />
                <YAxis {...axisProps} width={56} tickFormatter={(v) => formatCompact(v, cur)} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v) => formatMoney(Number(v), cur)} cursor={{ fill: 'rgba(124,92,255,.08)' }} />
                <Legend iconType="circle" />
                <Bar dataKey="Income" fill="#22C3A6" radius={[6, 6, 0, 0]} />
                <Bar dataKey="Expenses" fill="#3B6CFF" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="card p-5">
          <h2 className="font-bold">Spending by category</h2>
          <p className="muted text-xs">Selected period</p>
          {donut.length === 0 ? <EmptyState title="No expenses" message="No expenses recorded in this period." /> : (
            <>
              <div className="h-48">
                <ResponsiveContainer>
                  <PieChart>
                    <Pie data={donut} dataKey="value" nameKey="name" innerRadius={52} outerRadius={80} paddingAngle={2} stroke="none">
                      {donut.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} formatter={(v) => formatMoney(Number(v), cur)} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="mt-2 space-y-1.5">
                {donut.slice(0, 6).map((c, i) => (
                  <li key={c.name} className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: CHART_COLORS[i % CHART_COLORS.length] }} />{c.name}</span>
                    <span className="muted">{c.percent}%</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <section className="card p-5">
          <h2 className="font-bold">Monthly spending trend</h2>
          <div className="mt-4 h-56 text-slate-500 dark:text-slate-400">
            <ResponsiveContainer>
              <LineChart data={trend}>
                <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="label" {...axisProps} />
                <YAxis {...axisProps} width={56} tickFormatter={(v) => formatCompact(v, cur)} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v) => formatMoney(Number(v), cur)} />
                <Line type="monotone" dataKey="Expenses" stroke="#7C5CFF" strokeWidth={3} dot={{ r: 3 }} activeDot={{ r: 5 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="card p-5">
          <div className="flex items-center justify-between">
            <div><h2 className="font-bold">Budget consumption</h2><p className="muted text-xs">{formatMonth(data.budget_month)}</p></div>
            <Link to="/budgets" className="text-xs font-semibold text-brand-500 hover:underline">Manage</Link>
          </div>
          {data.budgets.length === 0 ? (
            <EmptyState title="No budgets for this month" message="Set a monthly or category budget to track your limits." action={<Link to="/budgets" className="btn-primary">Create budget</Link>} />
          ) : (
            <ul className="mt-4 space-y-4">
              {data.budgets.slice(0, 5).map((b) => (
                <li key={b.id}>
                  <div className="mb-1.5 flex items-center justify-between text-sm">
                    <span className="truncate font-semibold">{b.category_name}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${STATUS_BADGE[b.status]}`}>{b.percent_used}%</span>
                  </div>
                  <ProgressBar percent={b.percent_used} status={b.status} />
                  <p className="muted mt-1 text-xs">{formatMoney(b.spent, cur, 0)} of {formatMoney(b.amount, cur, 0)} · {STATUS_LABEL[b.status]}</p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-bold">Recent transactions</h2>
            <Link to="/transactions" className="text-xs font-semibold text-brand-500 hover:underline">View all</Link>
          </div>
          {data.recent_transactions.length === 0 ? <EmptyState title="Nothing yet" message="Your latest transactions will show up here." /> : (
            <ul className="mt-3 divide-y divide-slate-100 dark:divide-ink-700">
              {data.recent_transactions.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{t.description}</p>
                    <p className="muted text-xs">{t.category_name} · {formatDate(t.date)}</p>
                  </div>
                  <span className={`shrink-0 text-sm font-bold ${t.type === 'income' ? 'text-emerald-500' : 'text-rose-500'}`}>{t.type === 'income' ? '+' : '−'}{formatMoney(t.amount, cur)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="card p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2"><Target className="h-4 w-4 text-brand-500" /><h2 className="font-bold">Savings goals</h2></div>
            <Link to="/goals" className="text-xs font-semibold text-brand-500 hover:underline">Manage</Link>
          </div>
          {goals.length === 0 ? (
            <EmptyState title="No savings goals" message="Set a savings target to track your progress." action={<Link to="/goals" className="btn-primary">Create goal</Link>} />
          ) : (
            <ul className="mt-4 space-y-4">
              {goals.slice(0, 3).map((g) => (
                <li key={g.id}>
                  <div className="mb-1.5 flex items-center justify-between text-sm">
                    <span className="truncate font-semibold">{g.name}</span>
                    <span className="muted text-xs font-bold">{g.percent_complete}%</span>
                  </div>
                  <ProgressBar percent={g.percent_complete} status="ok" />
                  <p className="muted mt-1 text-xs">{formatMoney(g.current_amount, cur, 0)} of {formatMoney(g.target_amount, cur, 0)}</p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-violet-500" /><h2 className="font-bold">Smart insights</h2></div>
            <Link to="/insights" className="text-xs font-semibold text-brand-500 hover:underline">View all</Link>
          </div>
          {insights.length === 0 ? (
            <EmptyState title="No insights yet" message="Insights appear as you record transactions." />
          ) : (
            <ul className="mt-3 divide-y divide-slate-100 dark:divide-ink-700">
              {insights.slice(0, 3).map((ins) => (
                <li key={ins.id} className="py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold">{ins.title}</p>
                    {ins.metric && <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-bold dark:bg-ink-700">{ins.metric}</span>}
                  </div>
                  <p className="muted mt-0.5 text-xs">{ins.message}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
