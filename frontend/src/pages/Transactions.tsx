import { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Download, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { api, errorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import ConfirmDialog from '../components/ConfirmDialog';
import { EmptyState, ErrorState, PageHeader, Spinner } from '../components/ui';
import type { Transaction, TxPage } from '../types';
import { formatDate, formatMoney } from '../lib/format';

const PAGE_SIZE = 10;

export default function Transactions() {
  const { user } = useAuth();
  const { version, bump, categories, openTxModal } = useData();
  const toast = useToast();
  const cur = user?.currency ?? 'INR';

  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [sortBy, setSortBy] = useState<'date' | 'amount'>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const [data, setData] = useState<TxPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toDelete, setToDelete] = useState<Transaction | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);

  // debounce search
  useEffect(() => { const t = setTimeout(() => { setQ(search.trim()); setPage(1); }, 300); return () => clearTimeout(t); }, [search]);

  const load = useCallback(() => {
    if (start && end && start > end) { setError('The start date must not be after the end date.'); setLoading(false); return; }
    setLoading(true); setError('');
    api.get<TxPage>('/transactions', {
      params: {
        page, page_size: PAGE_SIZE, q: q || undefined, type: type || undefined,
        category_id: categoryId || undefined, start_date: start || undefined, end_date: end || undefined,
        sort_by: sortBy, sort_dir: sortDir,
      },
    }).then((r) => setData(r.data)).catch((e) => setError(errorMessage(e))).finally(() => setLoading(false));
  }, [page, q, type, categoryId, start, end, sortBy, sortDir]);

  useEffect(() => { load(); }, [load, version]);

  const resetPage = <T,>(setter: (v: T) => void) => (v: T) => { setter(v); setPage(1); };
  const toggleSort = (col: 'date' | 'amount') => {
    if (sortBy === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc')); else { setSortBy(col); setSortDir('desc'); }
    setPage(1);
  };
  const SortIcon = ({ col }: { col: 'date' | 'amount' }) => sortBy === col ? (sortDir === 'asc' ? <ArrowUp className="h-3.5 w-3.5" /> : <ArrowDown className="h-3.5 w-3.5" />) : null;

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try { await api.delete(`/transactions/${toDelete.id}`); toast.success('Transaction deleted'); setToDelete(null); bump(); }
    catch (e) { toast.error(errorMessage(e)); }
    finally { setDeleting(false); }
  };

  const filtersActive = !!(q || type || categoryId || start || end);
  const clearFilters = () => { setSearch(''); setQ(''); setType(''); setCategoryId(''); setStart(''); setEnd(''); setPage(1); };
  const amountCls = (t: Transaction) => (t.type === 'income' ? 'text-emerald-500' : 'text-rose-500');
  const sign = (t: Transaction) => (t.type === 'income' ? '+' : '−');

  const exportCsv = async () => {
    setExporting(true);
    try {
      const res = await api.get('/transactions/export', {
        params: {
          q: q || undefined, type: type || undefined, category_id: categoryId || undefined,
          start_date: start || undefined, end_date: end || undefined,
          sort_by: sortBy, sort_dir: sortDir,
        },
        responseType: 'blob',
      });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'spendwise-transactions.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success('CSV exported');
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div>
      <PageHeader title="Transactions" subtitle="Search, filter and manage every income and expense."
        actions={<>
          <button className="btn-ghost" onClick={exportCsv} disabled={exporting || !data || data.total === 0}>
            <Download className="h-4 w-4" /> {exporting ? 'Exporting…' : 'Export CSV'}
          </button>
          <button className="btn-primary" onClick={() => openTxModal()}><Plus className="h-4 w-4" /> Add transaction</button>
        </>} />

      <div className="card mb-4 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative sm:col-span-2">
          <Search className="muted pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" />
          <input aria-label="Search transactions" className="input !pl-9" placeholder="Search description or notes…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select aria-label="Filter by type" className="input" value={type} onChange={(e) => resetPage(setType)(e.target.value)}>
          <option value="">Income & expense</option><option value="income">Income only</option><option value="expense">Expenses only</option>
        </select>
        <select aria-label="Filter by category" className="input" value={categoryId} onChange={(e) => resetPage(setCategoryId)(e.target.value)}>
          <option value="">All categories</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.type})</option>)}
        </select>
        <input aria-label="From date" type="date" className="input" value={start} onChange={(e) => resetPage(setStart)(e.target.value)} />
        <input aria-label="To date" type="date" className="input" value={end} onChange={(e) => resetPage(setEnd)(e.target.value)} />
      </div>

      {error ? <ErrorState message={error} onRetry={load} /> : !data ? <Spinner /> : (
        <div className={`card overflow-hidden ${loading ? 'opacity-70' : ''}`}>
          {data.total === 0 ? (
            <EmptyState title={filtersActive ? 'No matching transactions' : 'No transactions yet'}
              message={filtersActive ? 'Try changing or clearing your filters.' : 'Add your first transaction to get started.'}
              action={filtersActive ? <button className="btn-ghost" onClick={clearFilters}>Clear filters</button> : <button className="btn-primary" onClick={() => openTxModal()}><Plus className="h-4 w-4" /> Add transaction</button>} />
          ) : (
            <>
              <div className="muted flex flex-wrap gap-x-6 gap-y-1 border-b border-slate-100 px-5 py-3 text-xs dark:border-ink-700">
                <span>{data.total} result{data.total === 1 ? '' : 's'}</span>
                <span>Income: <b className="text-emerald-500">{formatMoney(data.total_income, cur)}</b></span>
                <span>Expenses: <b className="text-rose-500">{formatMoney(data.total_expense, cur)}</b></span>
              </div>

              {/* Desktop table */}
              <table className="hidden w-full text-sm md:table">
                <thead>
                  <tr className="muted border-b border-slate-100 text-left text-xs uppercase tracking-wide dark:border-ink-700">
                    <th className="px-5 py-3 font-semibold"><button className="inline-flex items-center gap-1" onClick={() => toggleSort('date')}>Date <SortIcon col="date" /></button></th>
                    <th className="px-3 py-3 font-semibold">Description</th>
                    <th className="px-3 py-3 font-semibold">Category</th>
                    <th className="px-3 py-3 font-semibold">Method</th>
                    <th className="px-3 py-3 text-right font-semibold"><button className="inline-flex items-center gap-1" onClick={() => toggleSort('amount')}>Amount <SortIcon col="amount" /></button></th>
                    <th className="px-5 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((t) => (
                    <tr key={t.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50 dark:border-ink-700 dark:hover:bg-ink-700/40">
                      <td className="whitespace-nowrap px-5 py-3">{formatDate(t.date)}</td>
                      <td className="max-w-[260px] px-3 py-3"><p className="truncate font-semibold">{t.description}</p>{t.notes && <p className="muted truncate text-xs">{t.notes}</p>}</td>
                      <td className="px-3 py-3"><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold dark:bg-ink-700">{t.category_name}</span></td>
                      <td className="muted px-3 py-3">{t.payment_method}</td>
                      <td className={`whitespace-nowrap px-3 py-3 text-right font-bold ${amountCls(t)}`}>{sign(t)}{formatMoney(t.amount, cur)}</td>
                      <td className="whitespace-nowrap px-5 py-3 text-right">
                        <button aria-label={`Edit ${t.description}`} className="muted rounded-lg p-2 hover:bg-slate-100 hover:text-brand-500 dark:hover:bg-ink-700" onClick={() => openTxModal(t)}><Pencil className="h-4 w-4" /></button>
                        <button aria-label={`Delete ${t.description}`} className="muted rounded-lg p-2 hover:bg-slate-100 hover:text-rose-500 dark:hover:bg-ink-700" onClick={() => setToDelete(t)}><Trash2 className="h-4 w-4" /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Mobile cards */}
              <ul className="divide-y divide-slate-100 dark:divide-ink-700 md:hidden">
                {data.items.map((t) => (
                  <li key={t.id} className="flex items-start justify-between gap-3 p-4">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{t.description}</p>
                      <p className="muted text-xs">{t.category_name} · {t.payment_method} · {formatDate(t.date)}</p>
                      <div className="mt-2 flex gap-3 text-xs font-semibold">
                        <button className="text-brand-500" onClick={() => openTxModal(t)}>Edit</button>
                        <button className="text-rose-500" onClick={() => setToDelete(t)}>Delete</button>
                      </div>
                    </div>
                    <span className={`shrink-0 font-bold ${amountCls(t)}`}>{sign(t)}{formatMoney(t.amount, cur)}</span>
                  </li>
                ))}
              </ul>

              <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 dark:border-ink-700">
                <p className="muted text-xs">Page {data.page} of {data.pages}</p>
                <div className="flex gap-2">
                  <button className="btn-ghost !p-2" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}><ChevronLeft className="h-4 w-4" /></button>
                  <button className="btn-ghost !p-2" aria-label="Next page" disabled={page >= data.pages} onClick={() => setPage((p) => p + 1)}><ChevronRight className="h-4 w-4" /></button>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      <ConfirmDialog open={!!toDelete} busy={deleting} title="Delete transaction?"
        message={toDelete ? `“${toDelete.description}” (${formatMoney(toDelete.amount, cur)}) will be permanently removed and your balance and budgets will update.` : ''}
        onConfirm={confirmDelete} onCancel={() => setToDelete(null)} />
    </div>
  );
}
