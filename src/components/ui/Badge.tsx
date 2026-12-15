import { ar } from '../../i18n/ar';

export type PriorityLevel = 'high' | 'medium' | 'low';
export type StageColorName = 'sky' | 'teal' | 'violet' | 'amber' | 'emerald' | 'rose';

export function getStageDotClass(color: string): string {
  switch (color) {
    case 'sky':
      return 'bg-sky-500';
    case 'violet':
      return 'bg-violet-500';
    case 'amber':
      return 'bg-amber-500';
    case 'emerald':
      return 'bg-emerald-500';
    case 'rose':
      return 'bg-rose-500';
    default:
      return 'bg-indigo-500';
  }
}

export function getStageBorderAccentClass(color: string): string {
  switch (color) {
    case 'sky':
      return 'border-t-sky-500';
    case 'violet':
      return 'border-t-violet-500';
    case 'amber':
      return 'border-t-amber-500';
    case 'emerald':
      return 'border-t-emerald-500';
    case 'rose':
      return 'border-t-rose-500';
    default:
      return 'border-t-indigo-500';
  }
}

export function getLeadStatusDotClass(status: string): string {
  switch (status) {
    case 'qualified':
      return 'bg-indigo-500';
    case 'won':
      return 'bg-emerald-500';
    case 'contacted':
      return 'bg-amber-500';
    case 'lost':
      return 'bg-rose-500';
    default:
      return 'bg-sky-500';
  }
}

export function PriorityBadge({ priority }: { priority: string }) {
  const styles: Record<PriorityLevel, string> = {
    high: 'border-amber-200 bg-amber-50 text-amber-700',
    medium: 'border-indigo-200 bg-indigo-50/70 text-indigo-700',
    low: 'border-slate-200 bg-slate-100 text-slate-600',
  };
  const key: PriorityLevel = priority === 'high' || priority === 'low' ? priority : 'medium';

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${styles[key]}`}
    >
      {key === 'high' ? (
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
      ) : null}
      {ar.common.priorities[key]}
    </span>
  );
}

export function LeadStatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = ar.leads.statuses;
  const label = map[status] ?? status;

  const toneMap: Record<string, string> = {
    new: 'border-sky-200 bg-sky-50 text-sky-700',
    contacted: 'border-amber-200 bg-amber-50 text-amber-700',
    qualified: 'border-indigo-200 bg-indigo-50 text-indigo-700',
    won: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    lost: 'border-rose-200 bg-rose-50 text-rose-700',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${
        toneMap[status] ?? 'border-slate-200 bg-slate-50 text-slate-700'
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${getLeadStatusDotClass(status)}`} />
      {label}
    </span>
  );
}

export function RoleBadge({ role }: { role: string }) {
  const map: Record<string, string> = ar.team.roles;
  const label = map[role] ?? role;
  const isElevated = role === 'owner' || role === 'admin';

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${
        isElevated
          ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
          : 'border-slate-200 bg-slate-100 text-slate-700'
      }`}
    >
      {label}
    </span>
  );
}
