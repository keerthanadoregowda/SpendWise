import { ReactNode } from 'react';
import AnimatedNumber from './AnimatedNumber';

export default function StatCard({ label, value, format, icon, tone, hint }: {
  label: string; value: number; format: (n: number) => string; icon: ReactNode;
  tone: 'blue' | 'green' | 'red' | 'violet'; hint?: string;
}) {
  const tones = {
    blue: 'bg-brand-500/10 text-brand-500', green: 'bg-emerald-500/10 text-emerald-500',
    red: 'bg-rose-500/10 text-rose-500', violet: 'bg-violet-500/10 text-violet-500',
  };
  return (
    <div className="card fade-up p-5">
      <div className="flex items-center justify-between">
        <p className="muted text-sm font-medium">{label}</p>
        <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${tones[tone]}`}>{icon}</span>
      </div>
      <p className="mt-3 truncate text-2xl font-extrabold tracking-tight sm:text-[1.7rem]"><AnimatedNumber value={value} format={format} /></p>
      {hint && <p className="muted mt-1 text-xs">{hint}</p>}
    </div>
  );
}
