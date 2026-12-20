import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDate } from '../../lib/format';
import {
  attentionTotal,
  useAttentionCountsQuery,
  useAttentionItemsQuery,
  type AttentionItem,
  type AttentionKind,
} from '../../features/alerts/alerts';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';
import { BellIcon } from '../../components/ui/Icons';

const ORDER: AttentionKind[] = ['hold', 'lead', 'commission', 'approval'];

/**
 * The record the row is about, not the list it lives in. `ref_id` is the lead, the approval,
 * the commission or the hold itself, and each screen opens that one when it is given the id.
 */
function linkFor(item: AttentionItem): string {
  switch (item.kind) {
    case 'lead':
      return `/leads/${item.ref_id}`;
    case 'approval':
      return `/approvals?focus=${item.ref_id}`;
    case 'commission':
      return `/commissions?focus=${item.ref_id}`;
    default:
      return `/reservations?focus=${item.ref_id}`;
  }
}

function detailFor(item: AttentionItem): string {
  if (item.kind === 'lead') {
    return item.detail
      ? (ar.dormant.outcomes[item.detail as keyof typeof ar.dormant.outcomes] ?? item.detail)
      : '';
  }
  if (item.kind === 'approval') {
    return ar.approvals.kinds[item.detail as keyof typeof ar.approvals.kinds] ?? '';
  }
  return item.detail;
}

export function AlertsPage() {
  const itemsQuery = useAttentionItemsQuery();
  const countsQuery = useAttentionCountsQuery();

  const grouped = useMemo(() => {
    const map = new Map<AttentionKind, AttentionItem[]>();
    for (const kind of ORDER) map.set(kind, []);
    for (const item of itemsQuery.data ?? []) {
      const list = map.get(item.kind);
      if (list) list.push(item);
    }
    return map;
  }, [itemsQuery.data]);

  if (itemsQuery.isLoading) return <LoadingState />;
  if (itemsQuery.isError) {
    if (isPermissionError(itemsQuery.error)) return <NoPermissionState />;
    return (
      <ErrorState
        message={mapErrorToArabic(itemsQuery.error)}
        onRetry={() => void itemsQuery.refetch()}
      />
    );
  }

  const total = attentionTotal(countsQuery.data);

  return (
    <section className="space-y-5">
      <div>
        <h2 className="text-lg font-bold text-slate-900">{ar.alerts.title}</h2>
        <p className="text-xs text-slate-500">{ar.alerts.subtitle}</p>
      </div>

      {total === 0 ? (
        <div className="crm-card flex min-h-[220px] flex-col items-center justify-center gap-3 rounded-xl p-8 text-center">
          <BellIcon className="h-6 w-6 text-slate-300" />
          <p className="text-sm text-slate-500">{ar.alerts.empty}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {ORDER.map((kind) => {
            const rows = grouped.get(kind) ?? [];
            if (rows.length === 0) return null;
            return (
              <div key={kind} className="crm-card overflow-hidden rounded-xl">
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
                  <h3 className="text-sm font-bold text-slate-900">
                    {
                      ar.alerts[
                        kind === 'hold'
                          ? 'holds'
                          : kind === 'lead'
                            ? 'leads'
                            : kind === 'commission'
                              ? 'commissions'
                              : 'approvals'
                      ]
                    }
                  </h3>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 tabular-nums">
                    {rows.length}
                  </span>
                </div>
                <ul className="divide-y divide-slate-100">
                  {rows.map((item) => (
                    <li key={`${item.kind}-${item.ref_id}`} className="px-4 py-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-slate-900">
                            {item.title || ar.alerts.kinds[item.kind]}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {detailFor(item)}
                            {item.at ? ` · ${formatCairoDate(item.at)}` : ''}
                          </p>
                        </div>
                        <Link
                          to={linkFor(item)}
                          className={`inline-flex h-7 items-center rounded-md border px-2.5 text-[11px] font-medium ${
                            item.severity === 'danger'
                              ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {ar.alerts.open}
                        </Link>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
