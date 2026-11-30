import { FormEvent, ReactNode, useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { TrendingUp, Sparkles } from 'lucide-react';
import { api, errorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { FieldError } from '../components/ui';
import { Moon, Sun } from 'lucide-react';

function Shell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  const { theme, toggle } = useTheme();
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-gradient-to-br from-ink-900 via-ink-800 to-ink-700 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-brand-500/30 blur-3xl" />
        <div className="absolute -bottom-24 -left-16 h-96 w-96 rounded-full bg-violet-500/30 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-violet-500 shadow-glow"><TrendingUp className="h-6 w-6" /></div>
          <span className="text-2xl font-extrabold tracking-tight">SpendWise</span>
        </div>
        <div className="relative">
          <h2 className="text-4xl font-extrabold leading-tight tracking-tight">Track Smarter.<br />Spend Better.<br /><span className="bg-gradient-to-r from-brand-400 to-violet-400 bg-clip-text text-transparent">Save More.</span></h2>
          <p className="mt-4 max-w-md text-slate-300">Your income, expenses and budgets in one place, with live numbers from your own data.</p>
        </div>
        <p className="relative text-xs text-slate-400">Cloud Computing Technologies project · FastAPI · React · PostgreSQL · Docker</p>
      </div>
      <div className="relative flex items-center justify-center p-6">
        <button onClick={toggle} className="btn-ghost absolute right-4 top-4 !p-2.5" aria-label="Toggle theme">{theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}</button>
        <div className="fade-up w-full max-w-md">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-violet-500 text-white"><TrendingUp className="h-5 w-5" /></div>
            <span className="text-xl font-extrabold">SpendWise</span>
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight">{title}</h1>
          <p className="muted mt-1.5 mb-7">{subtitle}</p>
          {children}
        </div>
      </div>
    </div>
  );
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function Login() {
  const { user, login, demoLogin } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [demo, setDemo] = useState(false);

  useEffect(() => { api.get('/auth/demo-status').then((r) => setDemo(!!r.data.enabled)).catch(() => setDemo(false)); }, []);
  if (user) return <Navigate to="/" replace />;

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setFormError('');
    try { await fn(); navigate('/'); } catch (e) { setFormError(errorMessage(e)); setBusy(false); }
  };
  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    const e: typeof errors = {};
    if (!EMAIL_RE.test(email)) e.email = 'Enter a valid email address';
    if (!password) e.password = 'Enter your password';
    setErrors(e);
    if (Object.keys(e).length) return;
    run(() => login(email.trim(), password));
  };

  return (
    <Shell title="Welcome back" subtitle="Log in to see your finances.">
      <form onSubmit={submit} noValidate className="space-y-4">
        <div><label className="label" htmlFor="email">Email</label><input id="email" type="email" autoComplete="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} /><FieldError message={errors.email} /></div>
        <div><label className="label" htmlFor="password">Password</label><input id="password" type="password" autoComplete="current-password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} /><FieldError message={errors.password} /></div>
        {formError && <p className="rounded-xl bg-rose-500/10 px-3 py-2 text-sm text-rose-500" role="alert">{formError}</p>}
        <button className="btn-primary w-full" disabled={busy}>{busy ? 'Signing in…' : 'Log in'}</button>
      </form>
      {demo && (
        <button onClick={() => run(demoLogin)} disabled={busy} className="btn-ghost mt-3 w-full"><Sparkles className="h-4 w-4 text-violet-500" /> Try the demo account</button>
      )}
      <p className="muted mt-6 text-center text-sm">New to SpendWise? <Link to="/register" className="font-semibold text-brand-500 hover:underline">Create an account</Link></p>
    </Shell>
  );
}

export function Register() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to="/" replace />;

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    const e: Record<string, string> = {};
    if (!name.trim()) e.name = 'Enter your name';
    if (!EMAIL_RE.test(email)) e.email = 'Enter a valid email address';
    if (password.length < 8) e.password = 'Use at least 8 characters';
    else if (password.length > 72) e.password = 'Use at most 72 characters';
    if (confirm !== password) e.confirm = 'Passwords do not match';
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true); setFormError('');
    try { await register(name.trim(), email.trim(), password); navigate('/'); }
    catch (err) { setFormError(errorMessage(err)); setBusy(false); }
  };

  return (
    <Shell title="Create your account" subtitle="Start tracking your money in minutes.">
      <form onSubmit={submit} noValidate className="space-y-4">
        <div><label className="label" htmlFor="name">Full name</label><input id="name" autoComplete="name" className="input" value={name} onChange={(e) => setName(e.target.value)} /><FieldError message={errors.name} /></div>
        <div><label className="label" htmlFor="email">Email</label><input id="email" type="email" autoComplete="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} /><FieldError message={errors.email} /></div>
        <div><label className="label" htmlFor="password">Password</label><input id="password" type="password" autoComplete="new-password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} /><FieldError message={errors.password} /></div>
        <div><label className="label" htmlFor="confirm">Confirm password</label><input id="confirm" type="password" autoComplete="new-password" className="input" value={confirm} onChange={(e) => setConfirm(e.target.value)} /><FieldError message={errors.confirm} /></div>
        {formError && <p className="rounded-xl bg-rose-500/10 px-3 py-2 text-sm text-rose-500" role="alert">{formError}</p>}
        <button className="btn-primary w-full" disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</button>
      </form>
      <p className="muted mt-6 text-center text-sm">Already have an account? <Link to="/login" className="font-semibold text-brand-500 hover:underline">Log in</Link></p>
    </Shell>
  );
}
