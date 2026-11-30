import { FormEvent, useState } from 'react';
import { KeyRound, Save, User as UserIcon } from 'lucide-react';
import { api, errorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { FieldError, PageHeader } from '../components/ui';
import type { User } from '../types';

const CURRENCIES = [
  { code: 'INR', label: 'INR (₹) – Indian Rupee' },
  { code: 'USD', label: 'USD ($) – US Dollar' },
  { code: 'EUR', label: 'EUR (€) – Euro' },
  { code: 'GBP', label: 'GBP (£) – British Pound' },
];

export default function Settings() {
  const { user, setUser } = useAuth();
  const toast = useToast();

  const [fullName, setFullName] = useState(user?.full_name ?? '');
  const [currency, setCurrency] = useState(user?.currency ?? 'INR');
  const [notifyBudget, setNotifyBudget] = useState(user?.notify_budget ?? true);
  const [notifyInsights, setNotifyInsights] = useState(user?.notify_insights ?? true);
  const [profileErr, setProfileErr] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwErrors, setPwErrors] = useState<Record<string, string>>({});
  const [pwFormErr, setPwFormErr] = useState('');
  const [savingPw, setSavingPw] = useState(false);

  const saveProfile = async (ev: FormEvent) => {
    ev.preventDefault();
    if (!fullName.trim()) { setProfileErr('Full name cannot be empty'); return; }
    setProfileErr(''); setSavingProfile(true);
    try {
      const r = await api.put<User>('/users/profile', {
        full_name: fullName.trim(),
        currency,
        notify_budget: notifyBudget,
        notify_insights: notifyInsights,
      });
      setUser(r.data);
      toast.success('Profile preferences saved');
    } catch (e) { setProfileErr(errorMessage(e)); }
    finally { setSavingProfile(false); }
  };

  const changePassword = async (ev: FormEvent) => {
    ev.preventDefault();
    const errs: Record<string, string> = {};
    if (!currentPassword) errs.current = 'Enter your current password';
    if (newPassword.length < 8) errs.new = 'Use at least 8 characters';
    if (confirmPassword !== newPassword) errs.confirm = 'Passwords do not match';
    setPwErrors(errs);
    if (Object.keys(errs).length) return;

    setPwFormErr(''); setSavingPw(true);
    try {
      await api.put('/users/password', { current_password: currentPassword, new_password: newPassword });
      setCurrentPassword(''); setNewPassword(''); setConfirmPassword('');
      toast.success('Password updated');
    } catch (e) { setPwFormErr(errorMessage(e)); }
    finally { setSavingPw(false); }
  };

  return (
    <div>
      <PageHeader title="Settings" subtitle="Manage your display currency, notification preferences, and account security." />

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-6">
          <div className="mb-4 flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-500/10 text-brand-500">
              <UserIcon className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-bold">Profile & preferences</h2>
              <p className="muted text-xs">{user?.email}</p>
            </div>
          </div>

          <form onSubmit={saveProfile} noValidate className="space-y-4">
            <div>
              <label className="label" htmlFor="s-name">Full name</label>
              <input id="s-name" className="input" maxLength={100} value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="s-currency">Display currency</label>
              <select id="s-currency" className="input" value={currency} onChange={(e) => setCurrency(e.target.value)}>
                {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
              </select>
            </div>
            <div className="space-y-2.5 rounded-xl border border-slate-200 p-3.5 dark:border-ink-700">
              <label className="flex cursor-pointer items-center justify-between gap-3 text-sm">
                <span>
                  <span className="block font-semibold">Budget threshold alerts</span>
                  <span className="muted text-xs">Notify at 80%, 100%, and over-budget thresholds</span>
                </span>
                <input type="checkbox" className="h-4 w-4 accent-brand-500" checked={notifyBudget} onChange={(e) => setNotifyBudget(e.target.checked)} />
              </label>
              <label className="flex cursor-pointer items-center justify-between gap-3 text-sm">
                <span>
                  <span className="block font-semibold">Smart insights notifications</span>
                  <span className="muted text-xs">Surface milestone and spending pattern alerts</span>
                </span>
                <input type="checkbox" className="h-4 w-4 accent-brand-500" checked={notifyInsights} onChange={(e) => setNotifyInsights(e.target.checked)} />
              </label>
            </div>
            {profileErr && <p className="rounded-xl bg-rose-500/10 px-3 py-2 text-sm text-rose-500" role="alert">{profileErr}</p>}
            <button className="btn-primary" disabled={savingProfile}><Save className="h-4 w-4" /> {savingProfile ? 'Saving…' : 'Save preferences'}</button>
          </form>
        </section>

        <section className="card p-6">
          <div className="mb-4 flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/10 text-violet-500">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-bold">Security</h2>
              <p className="muted text-xs">Update your account password</p>
            </div>
          </div>

          {user?.is_demo ? (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-700 dark:text-amber-300">
              Password changes are disabled for the shared demo account. Register a personal account to customize security settings.
            </div>
          ) : (
            <form onSubmit={changePassword} noValidate className="space-y-4">
              <div>
                <label className="label" htmlFor="pw-cur">Current password</label>
                <input id="pw-cur" type="password" className="input" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
                <FieldError message={pwErrors.current} />
              </div>
              <div>
                <label className="label" htmlFor="pw-new">New password</label>
                <input id="pw-new" type="password" className="input" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
                <FieldError message={pwErrors.new} />
              </div>
              <div>
                <label className="label" htmlFor="pw-conf">Confirm new password</label>
                <input id="pw-conf" type="password" className="input" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
                <FieldError message={pwErrors.confirm} />
              </div>
              {pwFormErr && <p className="rounded-xl bg-rose-500/10 px-3 py-2 text-sm text-rose-500" role="alert">{pwFormErr}</p>}
              <button className="btn-primary" disabled={savingPw}>{savingPw ? 'Updating…' : 'Change password'}</button>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
