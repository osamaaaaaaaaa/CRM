import { ar } from '../../i18n/ar';
import { usagePercent } from '../../features/subscription/types';

/**
 * Usage against a plan limit. A plan without the limit has no bar: an empty track reads as a
 * broken progress bar and a full one reads as "at the ceiling", so the row shows the count
 * with the "no limit" chip instead.
 */
export function UsageBar({
  label,
  used,
  limit,
}: {
  label: string;
  used: number;
  limit: number | null;
}) {
  const percent = usagePercent(used, limit);

  if (percent === null) {
    return (
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="flex items-center gap-1.5 font-medium text-slate-600">
          {label}
          <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
            {ar.subscription.unlimitedBadge}
          </span>
        </span>
        <span className="tabular-nums text-slate-500">{used}</span>
      </div>
    );
  }

  const tone = percent >= 90 ? 'bg-rose-500' : percent >= 70 ? 'bg-amber-500' : 'bg-blue-500';

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="font-medium text-slate-600">{label}</span>
        <span className="tabular-nums text-slate-500">
          {used} / {limit}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}
