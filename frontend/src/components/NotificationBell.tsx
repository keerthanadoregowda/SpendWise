import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Bell, Check, CheckCheck, Info, Sparkles, Trash2, Trophy } from 'lucide-react';
import { api, errorMessage } from '../api/client';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import type { AppNotification, NotificationList } from '../types';

function iconFor(type: string) {
  if (type === 'budget_exceeded') return <AlertTriangle className="h-4 w-4 text-rose-500" />;
  if (type === 'budget_reached' || type === 'budget_warning') return <AlertTriangle className="h-4 w-4 text-amber-500" />;
  if (type === 'goal_completed') return <Trophy className="h-4 w-4 text-emerald-500" />;
  if (type === 'insight') return <Sparkles className="h-4 w-4 text-violet-500" />;
  return <Info className="h-4 w-4 text-brand-500" />;
}

function timeAgo(iso: string): string {
  const diff = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diff < 60) return 'Just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

export default function NotificationBell() {
  const { version } = useData();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<NotificationList>({ items: [], unread_count: 0 });
  const [busy, setBusy] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  const load = useCallback(() => {
    api.get<NotificationList>('/notifications')
      .then((r) => setData(r.data))
      .catch(() => undefined);
  }, []);

  useEffect(() => { load(); }, [load, version]);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('mousedown', onClick);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('mousedown', onClick); window.removeEventListener('keydown', onKey); };
  }, [open]);

  const markRead = async (n: AppNotification) => {
    if (n.is_read) return;
    try {
      const r = await api.post<AppNotification>(`/notifications/${n.id}/read`);
      setData((prev) => ({
        items: prev.items.map((x) => (x.id === n.id ? r.data : x)),
        unread_count: Math.max(0, prev.unread_count - 1),
      }));
    } catch (e) { toast.error(errorMessage(e)); }
  };

  const markAllRead = async () => {
    setBusy(true);
    try {
      await api.post('/notifications/read-all');
      setData((prev) => ({ items: prev.items.map((x) => ({ ...x, is_read: true })), unread_count: 0 }));
    } catch (e) { toast.error(errorMessage(e)); }
    finally { setBusy(false); }
  };

  const remove = async (id: number, wasUnread: boolean) => {
    try {
      await api.delete(`/notifications/${id}`);
      setData((prev) => ({
        items: prev.items.filter((x) => x.id !== id),
        unread_count: wasUnread ? Math.max(0, prev.unread_count - 1) : prev.unread_count,
      }));
    } catch (e) { toast.error(errorMessage(e)); }
  };

  return (
    <div className="relative" ref={boxRef}>
      <button
        type="button"
        onClick={() => { setOpen((o) => !o); if (!open) load(); }}
        className="btn-ghost relative !p-2.5"
        aria-label="Notifications"
        title="Notifications"
      >
        <Bell className="h-[18px] w-[18px]" />
        {data.unread_count > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white shadow">
            {data.unread_count > 99 ? '99+' : data.unread_count}
          </span>
        )}
      </button>

      {open && (
        <div className="card absolute right-0 z-50 mt-2 w-80 overflow-hidden shadow-xl sm:w-96" role="dialog" aria-label="Notifications panel">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-ink-700">
            <div>
              <h3 className="text-sm font-bold">Notifications</h3>
              <p className="muted text-[11px]">{data.unread_count} unread</p>
            </div>
            {data.unread_count > 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={markAllRead}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-brand-500 hover:bg-brand-500/10"
              >
                <CheckCheck className="h-3.5 w-3.5" /> Mark all read
              </button>
            )}
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 dark:divide-ink-700">
            {data.items.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <Bell className="muted mx-auto mb-2 h-6 w-6 opacity-50" />
                <p className="text-sm font-semibold">You’re all caught up</p>
                <p className="muted mt-0.5 text-xs">Budget alerts and goal milestones appear here.</p>
              </div>
            ) : (
              data.items.map((n) => (
                <div
                  key={n.id}
                  className={`flex items-start gap-3 px-4 py-3 transition ${n.is_read ? 'opacity-75' : 'bg-brand-500/[0.04] dark:bg-brand-500/[0.08]'}`}
                >
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-100 dark:bg-ink-700">
                    {iconFor(n.type)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-bold leading-snug">{n.title}</p>
                      <span className="muted shrink-0 text-[10px]">{timeAgo(n.created_at)}</span>
                    </div>
                    <p className="muted mt-0.5 text-xs leading-relaxed">{n.message}</p>
                    <div className="mt-2 flex items-center gap-3">
                      {!n.is_read && (
                        <button
                          type="button"
                          onClick={() => markRead(n)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-500 hover:underline"
                        >
                          <Check className="h-3 w-3" /> Mark read
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => remove(n.id, !n.is_read)}
                        className="muted inline-flex items-center gap-1 text-[11px] font-semibold hover:text-rose-500"
                      >
                        <Trash2 className="h-3 w-3" /> Dismiss
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
