import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { t } from '../../i18n';
import { fillTemplate } from '../../lib/template';
import { countPhrase } from '../../lib/plural';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDate } from '../../lib/format';
import {
  attentionTotal,
  useAttentionCountsQuery,
  useAttentionItemsQuery,
  useDismissColdLeadMutation,
  type AttentionCounts,
  type AttentionItem,
  type AttentionKind,
  type ColdLeadDismissReason,
  type ColdLeadEngagement,
} from '../../features/alerts/alerts';
import { cairoDaysSince } from '../../features/today/reasons';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';
import { Button } from '../../components/ui/Button';
import { Sheet } from '../../components/ui/Sheet';
import { useToast } from '../../components/ui/useToast';
import { BellIcon } from '../../components/ui/Icons';

const ORDER: AttentionKind[] = ['hold', 'cold_lead', 'lead', 'commission', 'approval'];

const DISMISS_REASONS: ColdLeadDismissReason[] = ['contacted', 'not_hot', 'wrong_data', 'other'];

function groupLabel(kind: AttentionKind): string {
  switch (kind) {
    case 'hold':
      return t.alerts.holds;
    case 'lead':
      return t.alerts.leads;
    case 'cold_lead':
      return t.alerts.coldLeads;
    case 'commission':
      return t.alerts.commissions;
    default:
      return t.alerts.approvals;
  }
}

/**
 * The record the row is about, not the list it lives in. `ref_id` is the lead, the approval,
 * the commission or the hold itself, and each screen opens that one when it is given the id.
 */
function linkFor(item: AttentionItem): string {
  switch (item.kind) {
    case 'lead':
    case 'cold_lead':
      return `/leads/${item.ref_id}`;
    case 'approval':
      return `/approvals?focus=${item.ref_id}`;
    case 'commission':
      return `/commissions?focus=${item.ref_id}`;
    default:
      return `/reservations?focus=${item.ref_id}`;
  }
}

/** A cold lead says which engagement made it hot, and how long nobody has spoken to them. */
function coldLeadDetail(item: AttentionItem): string {
  const engagement = t.alerts.coldEngagement[item.detail as ColdLeadEngagement] ?? '';
  const days = item.at ? cairoDaysSince(item.at, new Date()) : 0;
  return fillTemplate(t.alerts.coldLine, {
    engagement,
    days: countPhrase(days, t.alerts.coldDays),
  });
}

function detailFor(item: AttentionItem): string {
  if (item.kind === 'cold_lead') return coldLeadDetail(item);
  if (item.kind === 'lead') {
    return item.detail
      ? (t.dormant.outcomes[item.detail as keyof typeof t.dormant.outcomes] ?? item.detail)
      : '';
  }
  if (item.kind === 'approval') {
    return t.approvals.kinds[item.detail as keyof typeof t.approvals.kinds] ?? '';
  }
  return item.detail;
}

function countFor(kind: AttentionKind, counts: AttentionCounts | undefined): number {
  if (!counts) return 0;
  switch (kind) {
    case 'hold':
      return counts.holds;
    case 'lead':
      return counts.leads;
    case 'cold_lead':
      return counts.coldLeads;
    case 'commission':
      return counts.commissions;
    default:
      return counts.approvals;
  }
}

export function AlertsPage() {
  const { notify } = useToast();
  const itemsQuery = useAttentionItemsQuery();
  const countsQuery = useAttentionCountsQuery();
  const dismiss = useDismissColdLeadMutation();

  const [target, setTarget] = useState<AttentionItem | null>(null);
  const [reason, setReason] = useState<ColdLeadDismissReason>('contacted');
  const [note, setNote] = useState('');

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
  const noteRequired = reason === 'other' && note.trim() === '';

  function openDismiss(item: AttentionItem) {
    setTarget(item);
    setReason('contacted');
    setNote('');
  }

  async function confirmDismiss() {
    if (!target) return;
    try {
      await dismiss.mutateAsync({
        leadId: target.ref_id,
        reason,
        note: note.trim() === '' ? null : note.trim(),
      });
      notify(t.alerts.dismissed);
      setTarget(null);
    } catch (error) {
      notify(mapErrorToArabic(error, 'save'));
    }
  }

  return (
    <section className="space-y-5">
      <div>
        <h2 className="text-lg font-bold text-slate-900">{t.alerts.title}</h2>
        <p className="text-xs text-slate-500">{t.alerts.subtitle}</p>
      </div>

      {total === 0 ? (
        <div className="crm-card flex min-h-[220px] flex-col items-center justify-center gap-3 rounded-xl p-8 text-center">
          <BellIcon className="h-6 w-6 text-slate-300" />
          <p className="text-sm text-slate-500">{t.alerts.empty}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {ORDER.map((kind) => {
            const rows = grouped.get(kind) ?? [];
            if (rows.length === 0) return null;
            return (
              <div key={kind} className="crm-card overflow-hidden rounded-xl">
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
                  <h3 className="text-sm font-bold text-slate-900">{groupLabel(kind)}</h3>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 tabular-nums">
                    {countFor(kind, countsQuery.data) || rows.length}
                  </span>
                </div>
                <ul className="divide-y divide-slate-100">
                  {rows.map((item) => (
                    <li key={`${item.kind}-${item.ref_id}`} className="px-4 py-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-slate-900">
                            {item.title || t.alerts.kinds[item.kind]}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {detailFor(item)}
                            {item.kind !== 'cold_lead' && item.at
                              ? ` · ${formatCairoDate(item.at)}`
                              : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {item.kind === 'cold_lead' ? (
                            <button
                              type="button"
                              onClick={() => openDismiss(item)}
                              className="inline-flex h-7 items-center rounded-md border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                            >
                              {t.alerts.dismiss}
                            </button>
                          ) : null}
                          <Link
                            to={linkFor(item)}
                            className={`inline-flex h-7 items-center rounded-md border px-2.5 text-[11px] font-medium ${
                              item.severity === 'danger'
                                ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            {t.alerts.open}
                          </Link>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}

      <Sheet
        open={target !== null}
        title={t.alerts.dismissTitle}
        subtitle={t.alerts.dismissHint}
        onClose={() => setTarget(null)}
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button variant="secondary" onClick={() => setTarget(null)}>
              {t.common.cancel}
            </Button>
            <Button
              onClick={() => void confirmDismiss()}
              disabled={dismiss.isPending || noteRequired}
            >
              {t.alerts.dismissConfirm}
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <p className="text-xs font-semibold text-slate-800">{target?.title ?? ''}</p>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-800" htmlFor="dismiss-reason">
              {t.alerts.dismissReasonLabel}
            </label>
            <select
              id="dismiss-reason"
              className="h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 shadow-2xs outline-none focus:border-blue-400"
              value={reason}
              onChange={(event) => setReason(event.target.value as ColdLeadDismissReason)}
            >
              {DISMISS_REASONS.map((value) => (
                <option key={value} value={value}>
                  {t.alerts.dismissReasons[value]}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-800" htmlFor="dismiss-note">
              {t.alerts.dismissNoteLabel}
            </label>
            <textarea
              id="dismiss-note"
              rows={3}
              className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 shadow-2xs outline-none focus:border-blue-400"
              placeholder={t.alerts.dismissNotePlaceholder}
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </div>
        </div>
      </Sheet>
    </section>
  );
}
