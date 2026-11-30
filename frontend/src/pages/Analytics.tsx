import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart,
  Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { Activity, ArrowDownRight, ArrowUpRight, CreditCard, PiggyBank, TrendingDown, TrendingUp } from 'lucide-react';
import { api, errorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import StatCard from '../components/StatCard';
import { EmptyState, ErrorState, PageHeader, Skeleton } from '../components/ui';
import type { AnalyticsOverview } from '../types';
import { CHART_COLORS, MONTH_NAMES, formatCompact, formatDate, formatMoney, num, toISODate } from '../lib/format';

type Mode = 'month' | '3m' | 'year' | 'custom';
const tooltipStyle = { background: 'var(--tooltip-bg)', border: '1px solid var(--tooltip-border)', borderRadius: 12, fontSize: 12 };

export default function Analytics() {
  const { user } = useAuth();
  const { version } = useData();
  const cur = user?.currency ?? 'INR';
  const now = new Date();

  const [mode, setMode] = useState<Mode>('month');
  const [month, setMonth] = useState(now.getMonth());
  const [year, setYear] = useState(now.getFullYear());
  const [monthsWindow, setMonthsWindow] = useState<6 | 12>(6);
  const [from, setFrom] = useState(toISODate(new Date(now.getFullYear(), now.getMonth(), 1)));
  const [to, setTo] = useState(toISODate(now));
  const [data, setData] = useState<AnalyticsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const range = useMemo(() => {
    if (mode === 'month') return { start: toISODate(new Date(year, month, 1)), end: toISODate(new Date(year, month + 1, 0)) };
    if (mode === '3m') {
      const start = new Date(now.getFullYear(), now.getMonth() - 2, 1);
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      return { start: toISODate(start), end: toISODate(end) };
    }
    if (mode === 'year') return { start: `${year}-01-01`, end: `${year}-12-31` };
    return { start: from, end: to };
  }, [mode, month, year, from, to]);

  const invalid = !range.start || !range.end || range.start > range.end;
  const years = useMemo(() => Array.from({ length: 6 }, (_, i) => now.getFullYear() - i), []);

  const load = useCallback(() => {
    if (invalid) return;
    setLoading(true); setError('');
    api.get<AnalyticsOverview>('/analytics/overview', {
      params: { start_date: range.start, end_date: range.end, months: monthsWindow },
    })
      .then((r) => setData(r.data))
      .catch((e) => setError(errorMessage(e)))
      .finally(() => setLoading(false));
  }, [range.start, range.end, monthsWindow, invalid]);

  useEffect(() => { load(); }, [load, version]);

  const fmt = (n: number) => formatMoney(n, cur);

  const controls = (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex rounded-xl bg-slate-200/70 p-1 dark:bg-ink-800" role="tablist">
        {([
          ['month', 'Month'],
          ['3m', '3 Months'],
          ['year', 'Year'],
          ['custom', 'Custom'],
        ] as [Mode, string][]).map(([m, lbl]) => (
          <button key={m} role="tab" aria-selected={mode === m} onClick={() => setMode(m)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${mode === m ? 'bg-white text-brand-600 shadow dark:bg-ink-600 dark:text-white' : 'muted'}`}>
            {lbl}
          </button>
        ))}
      </div>
      {mode === 'month' && (
        <select aria-label="Month" className="input !w-auto !py-2" value={month} onChange={(e) => setMonth(Number(e.target.value))}>
          {MONTH_NAMES.map((n, i) => <option key={n} value={i}>{n}</option>)}
        </select>
      )}
      {(mode === 'month' || mode === 'year') && (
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
      <select aria-label="Trend window" className="input !w-auto !py-2" value={monthsWindow} onChange={(e) => setMonthsWindow(Number(e.target.value) as 6 | 12)}>
        <option value={6}>6M trend</option>
        <option value={12}>12M trend</option>
      </select>
    </div>
  );

  const header = (
    <PageHeader title="Analytics" subtitle="Deep-dive cashflow, spending velocity, payment methods, and category trends." actions={controls} />
  );

  if (invalid) return <>{header}<ErrorState message="Choose a valid date range (start date must not be after end date)." /></>;
  if (error && !data) return <>{header}<ErrorState message={error} onRetry={load} /></>;
  if (!data) {
    return (
      <>{header}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-32" />)}</div>
        <div className="mt-4 grid gap-4 lg:grid-cols-2"><Skeleton className="h-80" /><Skeleton className="h-80" /></div>
      </>
    );
  }

  const daily = data.daily_spending.map((d) => ({ label: d.label, Income: num(d.income), Expenses: num(d.expense) }));
  const monthly = data.monthly_trend.map((m) => ({
    label: m.label, Income: num(m.income), Expenses: num(m.expense), Savings: num(m.net_savings),
  }));
  const expCats = data.category_breakdown.map((c) => ({ name: c.name, value: num(c.amount), percent: c.percent }));
  const incCats = data.income_breakdown.map((c) => ({ name: c.name, value: num(c.amount), percent: c.percent }));
  const axisProps = { stroke: 'currentColor', tick: { fill: 'currentColor', fontSize: 12 }, tickLine: false, axisLine: false } as const;

  const delta = data.expense_change_pct;
  const expenseHint = delta === null
    ? `${data.transaction_count} transactions in period`
    : `${delta >= 0 ? '+' : ''}${delta}% vs prior period`;

  return (
    <div className={loading ? 'opacity-70 transition-opacity' : 'transition-opacity'}>
      {header}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Period Income" tone="green" icon={<ArrowUpRight className="h-5 w-5" />} value={num(data.total_income)} format={fmt} hint={`${incCats.length} income source${incCats.length === 1 ? '' : 's'}`} />
        <StatCard label="Period Expenses" tone="red" icon={<ArrowDownRight className="h-5 w-5" />} value={num(data.total_expenses)} format={fmt} hint={expenseHint} />
        <StatCard label="Net Savings" tone="violet" icon={<PiggyBank className="h-5 w-5" />} value={num(data.net_savings)} format={fmt}
          hint={data.savings_rate === null ? 'No income recorded in period' : `${data.savings_rate}% savings rate`} />
        <StatCard label="Avg Daily Spend" tone="blue" icon={<Activity className="h-5 w-5" />} value={num(data.avg_daily_spend)} format={fmt}
          hint={`${data.transaction_count} total transactions`} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="card p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-bold">Cashflow over time</h2>
              <p className="muted text-xs">{formatDate(data.period.start_date)} – {formatDate(data.period.end_date)}</p>
            </div>
            {delta !== null && (
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${delta <= 0 ? 'bg-emerald-500/10 text-emerald-500' : 'bg-rose-500/10 text-rose-500'}`}>
                {delta <= 0 ? <TrendingDown className="h-3.5 w-3.5" /> : <TrendingUp className="h-3.5 w-3.5" />}
                {delta > 0 ? `+${delta}%` : `${delta}%`} spend
              </span>
            )}
          </div>
          {daily.every((d) => d.Income === 0 && d.Expenses === 0) ? (
            <EmptyState title="No activity in range" message="Try selecting another month or adding transactions." />
          ) : (
            <div className="mt-4 h-72 text-slate-500 dark:text-slate-400">
              <ResponsiveContainer>
                <AreaChart data={daily}>
                  <defs>
                    <linearGradient id="incFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#22C3A6" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#22C3A6" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="expFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3B6CFF" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#3B6CFF" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                  <XAxis dataKey="label" {...axisProps} minTickGap={20} />
                  <YAxis {...axisProps} width={56} tickFormatter={(v) => formatCompact(v, cur)} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v) => formatMoney(Number(v), cur)} />
                  <Legend iconType="circle" />
                  <Area type="monotone" dataKey="Income" stroke="#22C3A6" strokeWidth={2.5} fill="url(#incFill)" />
                  <Area type="monotone" dataKey="Expenses" stroke="#3B6CFF" strokeWidth={2.5} fill="url(#expFill)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="card p-5">
          <h2 className="font-bold">Monthly net savings trend</h2>
          <p className="muted text-xs">Last {monthsWindow} months</p>
          <div className="mt-4 h-72 text-slate-500 dark:text-slate-400">
            <ResponsiveContainer>
              <BarChart data={monthly} barGap={4}>
                <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="label" {...axisProps} />
                <YAxis {...axisProps} width={56} tickFormatter={(v) => formatCompact(v, cur)} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v) => formatMoney(Number(v), cur)} />
                <Legend iconType="circle" />
                <Bar dataKey="Income" fill="#22C3A6" radius={[6, 6, 0, 0]} />
                <Bar dataKey="Expenses" fill="#3B6CFF" radius={[6, 6, 0, 0]} />
                <Bar dataKey="Savings" fill="#7C5CFF" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <section className="card p-5">
          <h2 className="font-bold">Expense categories</h2>
          <p className="muted text-xs">Share of period spending</p>
          {expCats.length === 0 ? <EmptyState title="No expenses" message="No expenses in selected period." /> : (
            <>
              <div className="h-48">
                <ResponsiveContainer>
                  <PieChart>
                    <Pie data={expCats} dataKey="value" nameKey="name" innerRadius={48} outerRadius={78} paddingAngle={2} stroke="none">
                      {expCats.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} formatter={(v) => formatMoney(Number(v), cur)} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="mt-2 space-y-2">
                {expCats.map((c, i) => (
                  <li key={c.name} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 font-medium">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ background: CHART_COLORS[i % CHART_COLORS.length] }} />
                      {c.name}
                    </span>
                    <span className="muted">{formatMoney(c.value, cur, 0)} · {c.percent}%</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        <section className="card p-5">
          <h2 className="font-bold">Payment methods</h2>
          <p className="muted text-xs">How you spend in this period</p>
          {data.payment_methods.length === 0 ? <EmptyState title="No expense data" message="Payment method distribution will appear here." /> : (
            <ul className="mt-4 space-y-3.5">
              {data.payment_methods.map((pm, i) => (
                <li key={pm.method}>
                  <div className="mb-1 flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2 font-semibold"><CreditCard className="h-3.5 w-3.5 text-brand-500" /> {pm.method}</span>
                    <span className="text-xs font-bold">{formatMoney(pm.amount, cur, 0)}</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-ink-700">
                    <div className="h-full rounded-full" style={{ width: `${pm.percent}%`, background: CHART_COLORS[i % CHART_COLORS.length] }} />
                  </div>
                  <p className="muted mt-1 text-[11px]">{pm.percent}% of expenses · {pm.count} transaction{pm.count === 1 ? '' : 's'}</p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card p-5">
          <h2 className="font-bold">Largest expenses</h2>
          <p className="muted text-xs">Top 5 single outlays in period</p>
          {data.top_expenses.length === 0 ? <EmptyState title="No expenses" message="Your largest expenses will appear here." /> : (
            <ul className="mt-3 divide-y divide-slate-100 dark:divide-ink-700">
              {data.top_expenses.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{t.description}</p>
                    <p className="muted text-xs">{t.category_name} · {formatDate(t.date)}</p>
                  </div>
                  <span className="shrink-0 text-sm font-bold text-rose-500">{formatMoney(t.amount, cur)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {incCats.length > 0 && (
        <section className="card mt-4 p-5">
          <h2 className="font-bold">Savings & income sources</h2>
          <p className="muted text-xs">Monthly savings trajectory & income breakdown</p>
          <div className="mt-4 grid gap-6 lg:grid-cols-3">
            <div className="h-56 text-slate-500 dark:text-slate-400 lg:col-span-2">
              <ResponsiveContainer>
                <LineChart data={monthly}>
                  <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                  <XAxis dataKey="label" {...axisProps} />
                  <YAxis {...axisProps} width={56} tickFormatter={(v) => formatCompact(v, cur)} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v) => formatMoney(Number(v), cur)} />
                  <Line type="monotone" dataKey="Savings" stroke="#22C3A6" strokeWidth={3} dot={{ r: 3 }} activeDot={{ r: 5 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <ul className="space-y-3 self-center">
              {incCats.map((c, i) => (
                <li key={c.name} className="flex items-center justify-between rounded-xl border border-slate-100 px-3.5 py-2.5 text-sm dark:border-ink-700">
                  <span className="flex items-center gap-2 font-semibold">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: CHART_COLORS[(i + 2) % CHART_COLORS.length] }} />
                    {c.name}
                  </span>
                  <span className="font-bold text-emerald-500">{formatMoney(c.value, cur, 0)} ({c.percent}%)</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
    </div>
  );
}
