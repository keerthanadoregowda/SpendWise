import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { api, errorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import ConfirmDialog from '../components/ConfirmDialog';
import Modal from '../components/Modal';
import { EmptyState, ErrorState, FieldError, PageHeader, ProgressBar, Spinner, STATUS_BADGE, STATUS_LABEL } from '../components/ui';
import type { Budget } from '../types';
import { currentMonth, formatMonth, formatMoney, num } from '../lib/format';

export default function Budgets() {
  const { user } = useAuth();
  const { version, bump, categories } = useData();
  const toast = useToast();
  const cur = user?.currency ?? 'INR';

  const [month, setMonth] = useState(currentMonth());
  const [budgets, setBudgets] = useState<Budget[] | null>(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<Budget | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [toDelete, setToDelete] = useState<Budget | null>(null);
  const [deleting, setDeleting] = useState(false);

  // form
  const [catId, setCatId] = useState<string>('');
  const [amount, setAmount] = useState('');
  const [fMonth, setFMonth] = useState(currentMonth());
  const [amountErr, setAmountErr] = useState('');
  const [formErr, setFormErr] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    setError('');
    api.get<Budget[]>('/budgets', { params: { month } }).then((r) => setBudgets(r.data)).catch((e) => setError(errorMessage(e)));
  }, [month]);
  useEffect(() => { load(); }, [load, version]);

  const openForm = (b?: Budget) => {
    setEditing(b ?? null);
    setCatId(b ? (b.category_id === null ? '' : String(b.category_id)) : '');
    setAmount(b ? b.amount : '');
    setFMonth(b ? b.month : month);
    setAmountErr(''); setFormErr(''); setSaving(false);
    setFormOpen(true);
  };

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    if (!/^\d{1,10}(\.\d{1,2})?$/.test(amount.trim()) || parseFloat(amount) <= 0) { setAmountErr('Enter an amount greater than 0 (max 2 decimals)'); return; }
    if (!fMonth) { setFormErr('Pick a month'); return; }
    setAmountErr(''); setFormErr(''); setSaving(true);
    const body = { category_id: catId ? Number(catId) : null, month: fMonth, amount: amount.trim() };
    try {
      if (editing) await api.put(`/budgets/${editing.id}`, body); else await api.post('/budgets', body);
      toast.success(editing ? 'Budget updated' : 'Budget created');
      setFormOpen(false);
      if (fMonth !== month) setMonth(fMonth);
      bump();
    } catch (e) { setFormErr(errorMessage(e)); setSaving(false); }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try { await api.delete(`/budgets/${toDelete.id}`); toast.success('Budget deleted'); setToDelete(null); bump(); }
    catch (e) { toast.error(errorMessage(e)); }
    finally { setDeleting(false); }
  };

  const expenseCats = categories.filter((c) => c.type === 'expense');
  const overall = budgets?.find((b) => b.category_id === null);

  return (
    <div>
      <PageHeader title="Budgets" subtitle="Set limits and watch your spending against them in real time."
        actions={<>
          <input aria-label="Budget month" type="month" className="input !w-auto !py-2" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
          <button className="btn-primary" onClick={() => openForm()}><Plus className="h-4 w-4" /> New budget</button>
        </>} />

      {error ? <ErrorState message={error} onRetry={load} /> : !budgets ? <Spinner /> : budgets.length === 0 ? (
        <div className="card"><EmptyState title={`No budgets for ${formatMonth(month)}`} message="Create an overall monthly budget or one for a specific category. Alerts appear at 80% and 100% of the limit."
          action={<button className="btn-primary" onClick={() => openForm()}><Plus className="h-4 w-4" /> Create budget</button>} /></div>
      ) : (
        <>
          {overall && (
            <div className="card mb-4 bg-gradient-to-br from-brand-500/10 to-violet-500/10 p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div><p className="muted text-xs font-semibold uppercase tracking-wide">Overall · {formatMonth(overall.month)}</p>
                  <p className="mt-1 text-2xl font-extrabold">{formatMoney(overall.spent, cur)} <span className="muted text-base font-semibold">of {formatMoney(overall.amount, cur)}</span></p></div>
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${STATUS_BADGE[overall.status]}`}>{STATUS_LABEL[overall.status]}</span>
              </div>
              <div className="mt-4"><ProgressBar percent={overall.percent_used} status={overall.status} /></div>
              <p className="muted mt-2 text-xs">{overall.percent_used}% used · {num(overall.remaining) >= 0 ? `${formatMoney(overall.remaining, cur)} remaining` : `${formatMoney(Math.abs(num(overall.remaining)), cur)} over budget`}</p>
            </div>
          )}
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {budgets.filter((b) => b.category_id !== null).map((b) => (
              <div key={b.id} className="card fade-up p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0"><h3 className="truncate font-bold">{b.category_name}</h3><p className="muted text-xs">{formatMonth(b.month)}</p></div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${STATUS_BADGE[b.status]}`}>{STATUS_LABEL[b.status]}</span>
                </div>
                <p className="mt-3 text-xl font-extrabold">{formatMoney(b.spent, cur)} <span className="muted text-sm font-semibold">/ {formatMoney(b.amount, cur)}</span></p>
                <div className="mt-3"><ProgressBar percent={b.percent_used} status={b.status} /></div>
                <div className="muted mt-2 flex justify-between text-xs">
                  <span>{b.percent_used}% used</span>
                  <span>{num(b.remaining) >= 0 ? `${formatMoney(b.remaining, cur, 0)} left` : `${formatMoney(Math.abs(num(b.remaining)), cur, 0)} over`}</span>
                </div>
                <div className="mt-4 flex gap-1 border-t border-slate-100 pt-3 dark:border-ink-700">
                  <button className="muted flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-100 hover:text-brand-500 dark:hover:bg-ink-700" onClick={() => openForm(b)}><Pencil className="h-3.5 w-3.5" /> Edit</button>
                  <button className="muted flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-100 hover:text-rose-500 dark:hover:bg-ink-700" onClick={() => setToDelete(b)}><Trash2 className="h-3.5 w-3.5" /> Delete</button>
                </div>
              </div>
            ))}
          </div>
          {overall && (
            <div className="mt-4 flex gap-2 text-xs">
              <button className="btn-ghost !py-1.5 !text-xs" onClick={() => openForm(overall)}><Pencil className="h-3.5 w-3.5" /> Edit overall budget</button>
              <button className="btn-ghost !py-1.5 !text-xs" onClick={() => setToDelete(overall)}><Trash2 className="h-3.5 w-3.5" /> Delete overall budget</button>
            </div>
          )}
        </>
      )}

      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editing ? 'Edit budget' : 'New budget'}>
        <form onSubmit={submit} noValidate className="space-y-4">
          <div><label className="label" htmlFor="b-cat">Category</label>
            <select id="b-cat" className="input" value={catId} onChange={(e) => setCatId(e.target.value)}>
              <option value="">Overall monthly budget (all expenses)</option>
              {expenseCats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select></div>
          <div><label className="label" htmlFor="b-month">Month</label><input id="b-month" type="month" className="input" value={fMonth} onChange={(e) => setFMonth(e.target.value)} /></div>
          <div><label className="label" htmlFor="b-amt">Budget amount (₹)</label><input id="b-amt" className="input" inputMode="decimal" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} /><FieldError message={amountErr} /></div>
          {formErr && <p className="rounded-xl bg-rose-500/10 px-3 py-2 text-sm text-rose-500" role="alert">{formErr}</p>}
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" className="btn-ghost" onClick={() => setFormOpen(false)}>Cancel</button>
            <button className="btn-primary" disabled={saving}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Create budget'}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog open={!!toDelete} busy={deleting} title="Delete budget?"
        message={toDelete ? `The ${toDelete.category_name} budget for ${formatMonth(toDelete.month)} will be removed. Your transactions are not affected.` : ''}
        onConfirm={confirmDelete} onCancel={() => setToDelete(null)} />
    </div>
  );
}
