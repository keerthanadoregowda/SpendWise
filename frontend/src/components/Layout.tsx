import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, ArrowLeftRight, PiggyBank, BarChart3, Target, Sparkles,
  Settings, LogOut, Moon, Sun, Plus, TrendingUp,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useData } from '../context/DataContext';
import NotificationBell from './NotificationBell';

export const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/transactions', label: 'Transactions', icon: ArrowLeftRight },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/budgets', label: 'Budgets', icon: PiggyBank },
  { to: '/goals', label: 'Goals', icon: Target },
  { to: '/insights', label: 'Insights', icon: Sparkles },
];

function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-violet-500 text-white shadow-glow"><TrendingUp className="h-5 w-5" /></div>
      <div className="leading-tight">
        <p className="text-lg font-extrabold tracking-tight">SpendWise</p>
        <p className="muted text-[10px] font-medium uppercase tracking-wider">Track · Spend · Save</p>
      </div>
    </div>
  );
}

export default function Layout() {
  const { user, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const { openTxModal } = useData();
  const navigate = useNavigate();
  const doLogout = () => { logout(); navigate('/login'); };
  const link = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${isActive
      ? 'bg-gradient-to-r from-brand-500/15 to-violet-500/15 text-brand-600 dark:text-brand-400'
      : 'muted hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-ink-700 dark:hover:text-white'}`;

  return (
    <div className="min-h-screen lg:flex">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-slate-200 bg-white p-5 dark:border-ink-700 dark:bg-ink-800 lg:flex">
        <Logo />
        <nav className="mt-8 flex flex-1 flex-col gap-1">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={link}><n.icon className="h-[18px] w-[18px]" />{n.label}</NavLink>
          ))}
          <NavLink to="/settings" className={link}><Settings className="h-[18px] w-[18px]" />Settings</NavLink>
        </nav>
        <div className="mt-4 rounded-xl border border-slate-200 p-3 dark:border-ink-600">
          <p className="truncate text-sm font-semibold">{user?.full_name}</p>
          <p className="muted truncate text-xs">{user?.email}</p>
          <button onClick={doLogout} className="muted mt-3 flex items-center gap-2 text-xs font-semibold hover:text-rose-500"><LogOut className="h-4 w-4" /> Log out</button>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        {/* Top bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-slate-50/85 px-4 py-3 backdrop-blur dark:border-ink-700 dark:bg-ink-900/85 sm:px-6 lg:px-8">
          <div className="lg:hidden"><Logo /></div>
          <div className="hidden lg:block" />
          <div className="flex items-center gap-2">
            <button onClick={() => openTxModal()} className="btn-primary !px-3.5 !py-2"><Plus className="h-4 w-4" /><span className="hidden sm:inline">Add transaction</span><span className="sm:hidden">Add</span></button>
            <NotificationBell />
            <button onClick={toggle} className="btn-ghost !p-2.5" aria-label="Toggle dark / light theme" title="Toggle theme">
              {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
            </button>
            <NavLink to="/settings" className="btn-ghost !p-2.5 lg:hidden" aria-label="Settings" title="Settings"><Settings className="h-[18px] w-[18px]" /></NavLink>
            <button onClick={doLogout} className="btn-ghost !p-2.5 lg:hidden" aria-label="Log out"><LogOut className="h-[18px] w-[18px]" /></button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl px-4 pb-28 pt-6 sm:px-6 lg:px-8 lg:pb-10"><Outlet /></main>
      </div>

      {/* Mobile bottom navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-40 flex justify-around border-t border-slate-200 bg-white/95 px-2 py-1.5 backdrop-blur dark:border-ink-700 dark:bg-ink-800/95 lg:hidden">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end}
            className={({ isActive }) => `flex flex-1 flex-col items-center gap-0.5 rounded-lg py-1.5 text-[10px] font-semibold ${isActive ? 'text-brand-500' : 'muted'}`}>
            <n.icon className="h-5 w-5" />{n.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
