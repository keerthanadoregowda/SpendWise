import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Calendar, CheckCircle2, History, Pencil, Plus, PlusCircle, Target, Trash2 } from 'lucide-react';
import { api, errorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import ConfirmDialog from '../components/ConfirmDialog';
import Modal from '../components/Modal';
import StatCard from '../components/StatCard';
import { EmptyState, ErrorState, FieldError, PageHeader, ProgressBar, Spinner } from '../components/ui';
import type { SavingsGoal } from '../types';
import { formatDate, formatMoney, num, todayISO } from '../lib/format';

export default function Goals() {
  const { user } = useAuth();
  const { version, bump } = useData();
  const toast = useToast();
  const cur = user?.currency ?? 'INR';

  const [goals, setGoals] = useState<SavingsGoal[] | null>(null);
  const [error, setError] = useState('');

  // Goal create/edit modal
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<SavingsGoal | null>(null);
  const [name, setName] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [description, setDescription] = useState('');
  const [formErr, setFormErr] = useState('');
  const [nameErr, setNameErr] = useState('');
  const [amtErr, setAmtErr] = useState('');
  const [saving, setSaving] = useState(false);

  // Contribution modal
  const [contribGoal, setContribGoal] = useState<SavingsGoal | null>(null);
  const [cAmount, setCAmount] = useState('');
  const [cDate, setCDate] = useState(todayISO());
  const [cNote, setCNote] = useState('');
  const [cErr, setCErr] = useState('');
  const [cSaving, setCSaving] = useState(false);

  // History modal
  const [historyGoalId, setHistoryGoalId] = useState<number | null>(null);

  // Delete goal confirm
  const [toDelete, setToDelete] = useState<SavingsGoal | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(() => {
    setError('');
    api.get<SavingsGoal[]>('/goals').then((r) => setGoals(r.data)).catch((e) => setError(errorMessage(e)));
  }, []);

  useEffect(() => { load(); }, [load, version]);

  const historyGoal = useMemo(
    () => goals?.find((g) => g.id === historyGoalId) ?? null,
    [goals, historyGoalId],
  );

  const summary = useMemo(() => {
    const list = goals ?? [];
    const saved = list.reduce((acc, g) => acc + num(g.current_amount), 0);
    const target = list.reduce((acc, g) => acc + num(g.target_amount), 0);
    const completed = list.filter((g) => g.is_completed).length;
    return { saved, target, active: list.length - completed, completed };
  }, [goals]);

  const openGoalForm = (g?: SavingsGoal) => {
    setEditing(g ?? null);
    setName(g ? g.name : '');
    setTargetAmount(g ? g.target_amount : '');
    setTargetDate(g?.target_date ?? '');
    setDescription(g?.description ?? '');
    setFormErr(''); setNameErr(''); setAmtErr(''); setSaving(false);
    setFormOpen(true);
  };

  const submitGoal = async (ev: FormEvent) => {
    ev.preventDefault();
    let bad = false;
    if (!name.trim()) { setNameErr('Enter a goal name'); bad = true; } else setNameErr('');
    if (!/^\d{1,10}(\.\d{1,2})?$/.test(targetAmount.trim()) || parseFloat(targetAmount) <= 0) {
      setAmtErr('Enter a target amount greater than 0'); bad = true;
    } else setAmtErr('');
    if (bad) return;

    setSaving(true); setFormErr('');
    const body = {
      name: name.trim(),
      target_amount: targetAmount.trim(),
      target_date: targetDate || null,
      description: description.trim() || null,
    };
    try {
      if (editing) await api.put(`/goals/${editing.id}`, body);
      else await api.post('/goals', body);
      toast.success(editing ? 'Goal updated' : 'Savings goal created');
      setFormOpen(false);
      bump();
    } catch (e) { setFormErr(errorMessage(e)); setSaving(false); }
  };

  const openContrib = (g: SavingsGoal) => {
    setContribGoal(g);
    setCAmount('');
    setCDate(todayISO());
    setCNote('');
    setCErr('');
    setCSaving(false);
  };

  const submitContrib = async (ev: FormEvent) => {
    ev.preventDefault();
    if (!contribGoal) return;
    if (!/^\d{1,10}(\.\d{1,2})?$/.test(cAmount.trim()) || parseFloat(cAmount) <= 0) {
      setCErr('Enter a valid positive amount');
      return;
    }
    setCSaving(true); setCErr('');
    try {
      const r = await api.post<SavingsGoal>(`/goals/${contribGoal.id}/contributions`, {
        amount: cAmount.trim(),
        contributed_on: cDate || todayISO(),
        note: cNote.trim() || null,
      });
      toast.success(r.data.is_completed ? `Goal achieved: ${r.data.name}!` : 'Contribution added');
      setContribGoal(null);
      bump();
    } catch (e) { setCErr(errorMessage(e)); setCSaving(false); }
  };

  const removeContribution = async (goalId: number, contribId: number) => {
    try {
      await api.delete(`/goals/${goalId}/contributions/${contribId}`);
      toast.success('Contribution removed');
      bump();
    } catch (e) { toast.error(errorMessage(e)); }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await api.delete(`/goals/${toDelete.id}`);
      toast.success('Goal deleted');
      if (historyGoalId === toDelete.id) setHistoryGoalId(null);
      setToDelete(null);
      bump();
    } catch (e) { toast.error(errorMessage(e)); }
    finally { setDeleting(false); }
  };

  const fmt = (n: number) => formatMoney(n, cur);

  return (
    <div>
      <PageHeader title="Savings Goals" subtitle="Set milestones, log contributions, and watch your targets fill up."
        actions={<button className="btn-primary" onClick={() => openGoalForm()}><Plus className="h-4 w-4" /> New goal</button>} />

      {goals && goals.length > 0 && (
        <div className="mb-4 grid gap-4 sm:grid-cols-3">
          <StatCard label="Total Saved" tone="green" icon={<Target className="h-5 w-5" />} value={summary.saved} format={fmt}
            hint={`Across ${goals.length} goal${goals.length === 1 ? '' : 's'}`} />
          <StatCard label="Total Target" tone="blue" icon={<Calendar className="h-5 w-5" />} value={summary.target} format={fmt}
            hint={`${summary.active} active goal${summary.active === 1 ? '' : 's'}`} />
          <StatCard label="Completed Goals" tone="violet" icon={<CheckCircle2 className="h-5 w-5" />} value={summary.completed} format={(n) => String(Math.round(n))}
            hint={summary.completed > 0 ? 'Great momentum!' : 'Keep contributing steadily'} />
        </div>
      )}

      {error ? <ErrorState message={error} onRetry={load} /> : !goals ? <Spinner /> : goals.length === 0 ? (
        <div className="card">
          <EmptyState title="No savings goals yet" message="Create your first goal (like an Emergency Fund or Vacation) and track contributions toward it."
            action={<button className="btn-primary" onClick={() => openGoalForm()}><Plus className="h-4 w-4" /> Create goal</button>} />
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {goals.map((g) => (
            <div key={g.id} className="card fade-up flex flex-col justify-between p-5">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate font-bold">{g.name}</h3>
                    {g.description && <p className="muted mt-0.5 line-clamp-2 text-xs">{g.description}</p>}
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                    g.is_completed
                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                      : g.days_remaining !== null && g.days_remaining < 0
                        ? 'bg-rose-500/10 text-rose-500'
                        : 'bg-brand-500/10 text-brand-600 dark:text-brand-400'
                  }`}>
                    {g.is_completed ? 'Achieved' : g.days_remaining === null ? 'No deadline' : g.days_remaining < 0 ? 'Past due' : `${g.days_remaining}d left`}
                  </span>
                </div>

                <p className="mt-4 text-xl font-extrabold">
                  {formatMoney(g.current_amount, cur)} <span className="muted text-sm font-semibold">/ {formatMoney(g.target_amount, cur)}</span>
                </p>
                <div className="mt-3"><ProgressBar percent={g.percent_complete} status="ok" /></div>
                <div className="muted mt-2 flex justify-between text-xs">
                  <span>{g.percent_complete}% funded</span>
                  <span>{g.is_completed ? 'Target reached' : `${formatMoney(g.remaining_amount, cur, 0)} to go`}</span>
                </div>
                {g.target_date && (
                  <p className="muted mt-2 flex items-center gap-1.5 text-xs">
                    <Calendar className="h-3.5 w-3.5" /> Target date: {formatDate(g.target_date)}
                  </p>
                )}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-ink-700">
                <button className="btn-primary !px-3 !py-1.5 !text-xs" onClick={() => openContrib(g)}>
                  <PlusCircle className="h-3.5 w-3.5" /> Add money
                </button>
                <div className="flex items-center gap-1">
                  <button className="muted rounded-lg p-1.5 hover:bg-slate-100 hover:text-brand-500 dark:hover:bg-ink-700" title="Contribution history" aria-label={`History for ${g.name}`} onClick={() => setHistoryGoalId(g.id)}>
                    <History className="h-4 w-4" />
                  </button>
                  <button className="muted rounded-lg p-1.5 hover:bg-slate-100 hover:text-brand-500 dark:hover:bg-ink-700" title="Edit goal" aria-label={`Edit ${g.name}`} onClick={() => openGoalForm(g)}>
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button className="muted rounded-lg p-1.5 hover:bg-slate-100 hover:text-rose-500 dark:hover:bg-ink-700" title="Delete goal" aria-label={`Delete ${g.name}`} onClick={() => setToDelete(g)}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editing ? 'Edit savings goal' : 'New savings goal'}>
        <form onSubmit={submitGoal} noValidate className="space-y-4">
          <div>
            <label className="label" htmlFor="g-name">Goal name</label>
            <input id="g-name" className="input" maxLength={100} placeholder="e.g. Emergency Fund" value={name} onChange={(e) => setName(e.target.value)} />
            <FieldError message={nameErr} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="g-amt">Target amount</label>
              <input id="g-amt" className="input" inputMode="decimal" placeholder="0.00" value={targetAmount} onChange={(e) => setTargetAmount(e.target.value)} />
              <FieldError message={amtErr} />
            </div>
            <div>
              <label className="label" htmlFor="g-date">Target date (optional)</label>
              <input id="g-date" type="date" className="input" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="g-desc">Description (optional)</label>
            <textarea id="g-desc" className="input min-h-[72px]" maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          {formErr && <p className="rounded-xl bg-rose-500/10 px-3 py-2 text-sm text-rose-500" role="alert">{formErr}</p>}
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" className="btn-ghost" onClick={() => setFormOpen(false)}>Cancel</button>
            <button className="btn-primary" disabled={saving}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Create goal'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={!!contribGoal} onClose={() => setContribGoal(null)} title={contribGoal ? `Add money to ${contribGoal.name}` : 'Add contribution'}>
        <form onSubmit={submitContrib} noValidate className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="c-amt">Amount</label>
              <input id="c-amt" className="input" inputMode="decimal" placeholder="0.00" value={cAmount} onChange={(e) => setCAmount(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="c-date">Date</label>
              <input id="c-date" type="date" className="input" value={cDate} onChange={(e) => setCDate(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="c-note">Note (optional)</label>
            <input id="c-note" className="input" maxLength={200} placeholder="e.g. Monthly transfer" value={cNote} onChange={(e) => setCNote(e.target.value)} />
          </div>
          {cErr && <p className="rounded-xl bg-rose-500/10 px-3 py-2 text-sm text-rose-500" role="alert">{cErr}</p>}
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" className="btn-ghost" onClick={() => setContribGoal(null)}>Cancel</button>
            <button className="btn-primary" disabled={cSaving}>{cSaving ? 'Adding…' : 'Add contribution'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={!!historyGoal} onClose={() => setHistoryGoalId(null)} title={historyGoal ? `${historyGoal.name} · Contributions` : 'Contributions'} wide>
        {historyGoal && (
          historyGoal.contributions.length === 0 ? (
            <EmptyState title="No contributions yet" message="Add money to this goal to record your progress." />
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-ink-700">
              {historyGoal.contributions.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-emerald-500">+{formatMoney(c.amount, cur)}</p>
                    <p className="muted text-xs">{formatDate(c.contributed_on)}{c.note ? ` · ${c.note}` : ''}</p>
                  </div>
                  <button className="muted rounded-lg p-1.5 hover:bg-slate-100 hover:text-rose-500 dark:hover:bg-ink-700"
                    aria-label="Remove contribution" onClick={() => removeContribution(historyGoal.id, c.id)}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )
        )}
      </Modal>

      <ConfirmDialog open={!!toDelete} busy={deleting} title="Delete savings goal?"
        message={toDelete ? `“${toDelete.name}” and its contribution history will be permanently removed.` : ''}
        onConfirm={confirmDelete} onCancel={() => setToDelete(null)} />
    </div>
  );
}
