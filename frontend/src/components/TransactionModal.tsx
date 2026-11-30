import { FormEvent, useEffect, useMemo, useState } from 'react';
import Modal from './Modal';
import { FieldError } from './ui';
import { api, errorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';
import { PAYMENT_METHODS, Category, Transaction, TxType } from '../types';
import { todayISO } from '../lib/format';

interface Props {
  open: boolean; transaction: Transaction | null; categories: Category[];
  onClose: () => void; onSaved: () => void;
}
type Errors = Partial<Record<'amount' | 'description' | 'category' | 'date', string>>;

export default function TransactionModal({ open, transaction, categories, onClose, onSaved }: Props) {
  const toast = useToast();
  const [type, setType] = useState<TxType>('expense');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState<number | ''>('');
  const [date, setDate] = useState(todayISO());
  const [method, setMethod] = useState<string>('UPI');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const options = useMemo(() => categories.filter((c) => c.type === type), [categories, type]);

  useEffect(() => {
    if (!open) return;
    setErrors({}); setFormError(''); setSaving(false);
    if (transaction) {
      setType(transaction.type); setAmount(transaction.amount); setDescription(transaction.description);
      setCategoryId(transaction.category_id); setDate(transaction.date); setMethod(transaction.payment_method);
      setNotes(transaction.notes ?? '');
    } else {
      setType('expense'); setAmount(''); setDescription(''); setCategoryId(''); setDate(todayISO()); setMethod('UPI'); setNotes('');
    }
  }, [open, transaction]);

  const switchType = (t: TxType) => {
    setType(t);
    if (!categories.some((c) => c.id === categoryId && c.type === t)) setCategoryId('');
  };

  const validate = (): Errors => {
    const e: Errors = {};
    if (!/^\d{1,10}(\.\d{1,2})?$/.test(amount.trim()) || parseFloat(amount) <= 0) e.amount = 'Enter an amount greater than 0 (max 2 decimals)';
    if (!description.trim()) e.description = 'Description is required';
    if (categoryId === '') e.category = 'Choose a category';
    if (!date) e.date = 'Pick a date';
    return e;
  };

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true); setFormError('');
    const body = {
      type, amount: amount.trim(), description: description.trim(), category_id: categoryId,
      date, payment_method: method, notes: notes.trim() || null,
    };
    try {
      if (transaction) await api.put(`/transactions/${transaction.id}`, body);
      else await api.post('/transactions', body);
      toast.success(transaction ? 'Transaction updated' : `${type === 'income' ? 'Income' : 'Expense'} added`);
      onSaved();
      onClose();
    } catch (err) {
      setFormError(errorMessage(err));
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={transaction ? 'Edit transaction' : 'Add transaction'} wide>
      <form onSubmit={submit} noValidate className="space-y-4">
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-ink-900" role="tablist">
          {(['expense', 'income'] as TxType[]).map((t) => (
            <button key={t} type="button" role="tab" aria-selected={type === t} onClick={() => switchType(t)}
              className={`rounded-lg py-2 text-sm font-semibold capitalize transition ${type === t
                ? (t === 'expense' ? 'bg-rose-500 text-white shadow' : 'bg-emerald-500 text-white shadow')
                : 'muted hover:text-slate-900 dark:hover:text-white'}`}>{t}</button>
          ))}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="tx-amount">Amount (₹)</label>
            <input id="tx-amount" className="input" inputMode="decimal" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} />
            <FieldError message={errors.amount} />
          </div>
          <div>
            <label className="label" htmlFor="tx-date">Date</label>
            <input id="tx-date" type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
            <FieldError message={errors.date} />
          </div>
        </div>

        <div>
          <label className="label" htmlFor="tx-desc">Description</label>
          <input id="tx-desc" className="input" maxLength={200} placeholder="e.g. Grocery shopping" value={description} onChange={(e) => setDescription(e.target.value)} />
          <FieldError message={errors.description} />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="tx-cat">Category</label>
            <select id="tx-cat" className="input" value={categoryId} onChange={(e) => setCategoryId(e.target.value ? Number(e.target.value) : '')}>
              <option value="">Select category…</option>
              {options.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <FieldError message={errors.category} />
          </div>
          <div>
            <label className="label" htmlFor="tx-method">Payment method</label>
            <select id="tx-method" className="input" value={method} onChange={(e) => setMethod(e.target.value)}>
              {PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}
            </select>
          </div>
        </div>

        <div>
          <label className="label" htmlFor="tx-notes">Notes (optional)</label>
          <textarea id="tx-notes" className="input min-h-[72px]" maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>

        {formError && <p className="rounded-xl bg-rose-500/10 px-3 py-2 text-sm text-rose-500" role="alert">{formError}</p>}

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Saving…' : transaction ? 'Save changes' : 'Add transaction'}</button>
        </div>
      </form>
    </Modal>
  );
}
