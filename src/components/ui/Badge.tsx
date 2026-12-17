import { ar } from '../../i18n/ar';

export type PriorityLevel = 'high' | 'medium' | 'low';
export type StageColorName = 'sky' | 'teal' | 'slate' | 'amber' | 'emerald' | 'rose';

export function getStageDotClass(color: string): string {
  switch (color) {
    case 'sky':
      return 'bg-sky-500';
    case 'slate':
      return 'bg-slate-500';
    case 'amber':
      return 'bg-amber-500';
    case 'emerald':
      return 'bg-emerald-500';
    case 'rose':
      return 'bg-rose-500';
    default:
      return 'bg-blue-500';
  }
}

export function getStageBorderAccentClass(color: string): string {
  switch (color) {
    case 'sky':
      return 'border-t-sky-500';
    case 'slate':
      return 'border-t-slate-500';
    case 'amber':
      return 'border-t-amber-500';
    case 'emerald':
      return 'border-t-emerald-500';
    case 'rose':
      return 'border-t-rose-500';
    default:
      return 'border-t-blue-500';
  }
}

export function getLeadStatusDotClass(status: string): string {
  switch (status) {
    case 'qualified':
      return 'bg-blue-500';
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
    medium: 'border-blue-200 bg-blue-50/70 text-blue-700',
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
    qualified: 'border-blue-200 bg-blue-50 text-blue-700',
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
          ? 'border-blue-200 bg-blue-50 text-blue-700'
          : 'border-slate-200 bg-slate-100 text-slate-700'
      }`}
    >
      {label}
    </span>
  );
}

export function getInvoiceStatusDotClass(status: string): string {
  switch (status) {
    case 'sent':
      return 'bg-sky-500';
    case 'partially_paid':
      return 'bg-teal-500';
    case 'paid':
      return 'bg-emerald-500';
    case 'overdue':
      return 'bg-rose-500';
    case 'void':
      return 'bg-slate-300';
    default:
      return 'bg-slate-400';
  }
}

export function InvoiceStatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = ar.invoices.statuses;
  const label = map[status] ?? status;

  const toneMap: Record<string, string> = {
    draft: 'border-slate-200 bg-slate-100 text-slate-600',
    sent: 'border-sky-200 bg-sky-50 text-sky-700',
    partially_paid: 'border-teal-200 bg-teal-50 text-teal-700',
    paid: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    overdue: 'border-rose-200 bg-rose-50 text-rose-700',
    void: 'border-slate-200 bg-slate-100 text-slate-500 line-through',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${
        toneMap[status] ?? 'border-slate-200 bg-slate-50 text-slate-700'
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${getInvoiceStatusDotClass(status)}`} />
      {label}
    </span>
  );
}

export function getQuotationStatusDotClass(status: string): string {
  switch (status) {
    case 'sent':
      return 'bg-sky-500';
    case 'accepted':
      return 'bg-emerald-500';
    case 'rejected':
      return 'bg-rose-500';
    case 'expired':
      return 'bg-amber-500';
    default:
      return 'bg-slate-400';
  }
}

export function QuotationStatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = ar.quotations.statuses;
  const label = map[status] ?? status;

  const toneMap: Record<string, string> = {
    draft: 'border-slate-200 bg-slate-100 text-slate-600',
    sent: 'border-sky-200 bg-sky-50 text-sky-700',
    accepted: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    rejected: 'border-rose-200 bg-rose-50 text-rose-700',
    expired: 'border-amber-200 bg-amber-50 text-amber-700',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${
        toneMap[status] ?? 'border-slate-200 bg-slate-50 text-slate-700'
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${getQuotationStatusDotClass(status)}`} />
      {label}
    </span>
  );
}

export function getUnitStatusDotClass(status: string): string {
  switch (status) {
    case 'available':
      return 'bg-emerald-500';
    case 'reserved':
      return 'bg-amber-500';
    case 'contracted':
      return 'bg-sky-500';
    case 'sold':
      return 'bg-slate-500';
    default:
      return 'bg-slate-400';
  }
}

export function UnitStatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = ar.units.statuses;
  const label = map[status] ?? status;

  const toneMap: Record<string, string> = {
    available: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    reserved: 'border-amber-200 bg-amber-50 text-amber-700',
    contracted: 'border-sky-200 bg-sky-50 text-sky-700',
    sold: 'border-slate-200 bg-slate-100 text-slate-600',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${
        toneMap[status] ?? 'border-slate-200 bg-slate-50 text-slate-700'
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${getUnitStatusDotClass(status)}`} />
      {label}
    </span>
  );
}

export function PurchaseOrderStatusBadge({ status }: { status: string }) {
  const map = ar.purchaseOrders.statuses as Record<string, string>;
  const label = map[status] ?? status;

  const toneMap: Record<string, string> = {
    draft: 'border-slate-200 bg-slate-100 text-slate-600',
    approved: 'border-sky-200 bg-sky-50 text-sky-700',
    received: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    cancelled: 'border-rose-200 bg-rose-50 text-rose-700',
  };

  const dotMap: Record<string, string> = {
    draft: 'bg-slate-400',
    approved: 'bg-sky-500',
    received: 'bg-emerald-500',
    cancelled: 'bg-rose-500',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${
        toneMap[status] ?? 'border-slate-200 bg-slate-50 text-slate-700'
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dotMap[status] ?? 'bg-slate-400'}`} />
      {label}
    </span>
  );
}

export function StockLevelBadge({ status }: { status: 'ok' | 'low' | 'out' }) {
  const toneMap: Record<'ok' | 'low' | 'out', string> = {
    ok: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    low: 'border-amber-200 bg-amber-50 text-amber-700',
    out: 'border-rose-200 bg-rose-50 text-rose-700',
  };

  const dotMap: Record<'ok' | 'low' | 'out', string> = {
    ok: 'bg-emerald-500',
    low: 'bg-amber-500',
    out: 'bg-rose-500',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${toneMap[status]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dotMap[status]}`} />
      {ar.inventory.statuses[status]}
    </span>
  );
}

/** The customer tone the model read off the call: متحمس / متردد / رافض / محايد. */
export function CallToneBadge({ tone }: { tone: string | null }) {
  const toneMap: Record<string, string> = {
    متحمس: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    متردد: 'border-amber-200 bg-amber-50 text-amber-700',
    رافض: 'border-rose-200 bg-rose-50 text-rose-700',
    محايد: 'border-slate-200 bg-slate-100 text-slate-600',
  };

  const dotMap: Record<string, string> = {
    متحمس: 'bg-emerald-500',
    متردد: 'bg-amber-500',
    رافض: 'bg-rose-500',
    محايد: 'bg-slate-400',
  };

  const key = tone ?? 'محايد';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${
        toneMap[key] ?? 'border-slate-200 bg-slate-100 text-slate-600'
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dotMap[key] ?? 'bg-slate-400'}`} />
      {ar.calls.tones[key as keyof typeof ar.calls.tones] ?? key}
    </span>
  );
}

/** Where the call is in the upload → transcribe → analyse path. */
export function CallStatusBadge({ status }: { status: string }) {
  const toneMap: Record<string, string> = {
    uploaded: 'border-sky-200 bg-sky-50 text-sky-700',
    transcribing: 'border-amber-200 bg-amber-50 text-amber-700',
    transcribed: 'border-blue-200 bg-blue-50 text-blue-700',
    failed: 'border-rose-200 bg-rose-50 text-rose-700',
    analysed: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  };

  const dotMap: Record<string, string> = {
    uploaded: 'bg-sky-500',
    transcribing: 'bg-amber-500 animate-pulse',
    transcribed: 'bg-blue-500',
    failed: 'bg-rose-500',
    analysed: 'bg-emerald-500',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${
        toneMap[status] ?? 'border-slate-200 bg-slate-50 text-slate-700'
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dotMap[status] ?? 'bg-slate-400'}`} />
      {ar.calls.statuses[status as keyof typeof ar.calls.statuses] ?? status}
    </span>
  );
}
