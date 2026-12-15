import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDate, formatMoneyEGP } from '../../lib/format';
import { fillTemplate } from '../../lib/template';
import { useQuotationsQuery } from '../../features/quotations/queries';
import { displayStatus, isExpired } from '../../features/quotations/status';
import { todayInCairo } from '../../features/invoices/status';
import { QuotationStatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { AnimatedCurrency } from '../../components/ui/Motion';
import { PlusIcon, PrintIcon, QuotationsIcon, SearchIcon } from '../../components/ui/Icons';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  NoPermissionState,
} from '../../components/ui/StateView';

type StatusTab = 'all' | 'draft' | 'sent' | 'accepted' | 'rejected' | 'expired';

const TABS: StatusTab[] = ['all', 'draft', 'sent', 'accepted', 'rejected', 'expired'];

export function QuotationsPage() {
  const navigate = useNavigate();
  const quotationsQuery = useQuotationsQuery();
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<StatusTab>('all');

  const today = todayInCairo();
  const quotations = useMemo(() => quotationsQuery.data ?? [], [quotationsQuery.data]);

  const withStatus = useMemo(
    () => quotations.map((quotation) => ({ quotation, status: displayStatus(quotation, today) })),
    [quotations, today]
  );

  const counts = useMemo(() => {
    const base: Record<StatusTab, number> = {
      all: withStatus.length,
      draft: 0,
      sent: 0,
      accepted: 0,
      rejected: 0,
      expired: 0,
    };
    for (const row of withStatus) base[row.status] += 1;
    return base;
  }, [withStatus]);

  const values = useMemo(() => {
    let acceptedMinor = 0;
    let pendingMinor = 0;
    for (const row of withStatus) {
      if (row.status === 'accepted') acceptedMinor += row.quotation.total_minor;
      if (row.status === 'sent') pendingMinor += row.quotation.total_minor;
    }
    return { acceptedMinor, pendingMinor };
  }, [withStatus]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return withStatus.filter((row) => {
      if (tab !== 'all' && row.status !== tab) return false;
      if (!q) return true;
      return (
        row.quotation.number.toLowerCase().includes(q) ||
        row.quotation.buyer_name.toLowerCase().includes(q)
      );
    });
  }, [withStatus, search, tab]);

  const tabLabel: Record<StatusTab, string> = {
    all: ar.quotations.filterAll,
    draft: ar.quotations.statuses.draft,
    sent: ar.quotations.statuses.sent,
    accepted: ar.quotations.statuses.accepted,
    rejected: ar.quotations.statuses.rejected,
    expired: ar.quotations.statuses.expired,
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{ar.quotations.title}</h2>
          <p className="text-xs text-slate-500">{ar.quotations.subtitle}</p>
        </div>
        <Button onClick={() => navigate('/quotations/new')}>
          <PlusIcon />
          {ar.quotations.addButton}
        </Button>
      </div>

      {quotationsQuery.isLoading ? (
        <LoadingState />
      ) : quotationsQuery.isError ? (
        isPermissionError(quotationsQuery.error) ? (
          <NoPermissionState />
        ) : (
          <ErrorState
            message={mapErrorToArabic(quotationsQuery.error)}
            onRetry={() => void quotationsQuery.refetch()}
          />
        )
      ) : quotations.length === 0 ? (
        <EmptyState
          message={ar.quotations.empty}
          actionLabel={ar.quotations.addButton}
          onAction={() => navigate('/quotations/new')}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="crm-card animate-card-rise rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">{ar.quotations.kpiCount}</p>
              <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">{counts.all}</p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {fillTemplate(ar.quotations.kpiCountHint, { drafts: counts.draft })}
              </p>
            </div>
            <div className="crm-card animate-card-rise stagger-1 rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">{ar.quotations.kpiAccepted}</p>
              <p className="mt-1 text-2xl font-bold text-emerald-600">
                <AnimatedCurrency amountMinor={values.acceptedMinor} />
              </p>
            </div>
            <div className="crm-card animate-card-rise stagger-2 rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">{ar.quotations.kpiPending}</p>
              <p className="mt-1 text-2xl font-bold text-blue-600">
                <AnimatedCurrency amountMinor={values.pendingMinor} />
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {fillTemplate(ar.quotations.kpiPendingHint, { count: counts.sent })}
              </p>
            </div>
            <div className="crm-card animate-card-rise stagger-3 rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">{ar.quotations.kpiExpired}</p>
              <p className="mt-1 text-2xl font-bold text-amber-600 tabular-nums">
                {counts.expired}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {fillTemplate(ar.quotations.kpiExpiredHint, { count: counts.expired })}
              </p>
            </div>
          </div>

          <div className="crm-card space-y-3 rounded-xl p-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {TABS.map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setTab(value)}
                  className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs transition-all cursor-pointer ${
                    tab === value
                      ? 'border-blue-600 bg-blue-600 font-semibold text-white shadow-xs shadow-blue-600/20'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700'
                  }`}
                >
                  <span>{tabLabel[value]}</span>
                  <span
                    className={`tabular-nums ${tab === value ? 'text-white/80' : 'text-slate-400'}`}
                  >
                    {counts[value]}
                  </span>
                </button>
              ))}
            </div>

            <div className="relative">
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={ar.quotations.searchPlaceholder}
                className="h-8 w-full rounded-md border border-slate-200 bg-slate-50/70 ps-8 pe-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
              <SearchIcon className="pointer-events-none absolute start-2.5 top-2 h-4 w-4 text-slate-400" />
            </div>
          </div>

          {filtered.length === 0 ? (
            <EmptyState message={ar.common.noResults} />
          ) : (
            <>
              <div className="space-y-2.5 md:hidden">
                {filtered.map(({ quotation, status }) => (
                  <div
                    key={quotation.id}
                    className="crm-card animate-card-rise space-y-2.5 rounded-xl p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <Link to={`/quotations/${quotation.id}`} className="space-y-0.5">
                        <p className="text-sm font-bold text-slate-900 tabular-nums">
                          {quotation.number}
                        </p>
                        <p className="text-xs text-slate-600">{quotation.buyer_name || '—'}</p>
                      </Link>
                      <QuotationStatusBadge status={status} />
                    </div>
                    <div className="flex items-end justify-between gap-2 border-t border-slate-100 pt-2">
                      <div className="text-[11px] text-slate-500">
                        <p>
                          {ar.quotations.columns.issueDate}: {formatCairoDate(quotation.issue_date)}
                        </p>
                        <p
                          className={
                            isExpired(quotation, today) ? 'font-semibold text-amber-600' : ''
                          }
                        >
                          {ar.quotations.columns.validUntil}:{' '}
                          {quotation.valid_until ? formatCairoDate(quotation.valid_until) : '—'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-bold text-slate-900 tabular-nums">
                          {formatMoneyEGP(quotation.total_minor)}
                        </p>
                        <Link
                          to={`/quotations/${quotation.id}/print`}
                          title={ar.quotations.printButton}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:text-slate-900"
                        >
                          <PrintIcon />
                        </Link>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="crm-card animate-card-rise hidden overflow-x-auto rounded-xl md:block">
                <table className="w-full text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-semibold text-start">
                        {ar.quotations.columns.number}
                      </th>
                      <th className="px-4 py-3 font-semibold text-start">
                        {ar.quotations.columns.buyer}
                      </th>
                      <th className="px-4 py-3 font-semibold text-start">
                        {ar.quotations.columns.issueDate}
                      </th>
                      <th className="px-4 py-3 font-semibold text-start">
                        {ar.quotations.columns.validUntil}
                      </th>
                      <th className="px-4 py-3 font-semibold text-start">
                        {ar.quotations.columns.status}
                      </th>
                      <th className="px-4 py-3 font-semibold text-start">
                        {ar.quotations.columns.total}
                      </th>
                      <th className="px-4 py-3 font-semibold text-end">{ar.common.actions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filtered.map(({ quotation, status }) => (
                      <tr key={quotation.id} className="transition-colors hover:bg-blue-50/35">
                        <td className="px-4 py-3">
                          <Link
                            to={`/quotations/${quotation.id}`}
                            className="flex items-center gap-2.5 group"
                          >
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-blue-100 bg-blue-50 text-blue-600 transition-transform group-hover:scale-105">
                              <QuotationsIcon className="h-4 w-4" />
                            </span>
                            <span className="font-semibold text-slate-900 tabular-nums group-hover:text-blue-600">
                              {quotation.number}
                            </span>
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-xs font-medium text-slate-700">
                          {quotation.buyer_name || '—'}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500">
                          {formatCairoDate(quotation.issue_date)}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <span
                            className={
                              isExpired(quotation, today)
                                ? 'font-semibold text-amber-600'
                                : 'text-slate-500'
                            }
                          >
                            {quotation.valid_until ? formatCairoDate(quotation.valid_until) : '—'}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <QuotationStatusBadge status={status} />
                        </td>
                        <td className="px-4 py-3 text-xs font-bold text-slate-900 tabular-nums whitespace-nowrap">
                          {formatMoneyEGP(quotation.total_minor)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <Link
                              to={`/quotations/${quotation.id}/print`}
                              title={ar.quotations.printButton}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:text-slate-900"
                            >
                              <PrintIcon />
                            </Link>
                            <Link
                              to={`/quotations/${quotation.id}`}
                              className="inline-flex h-7 items-center rounded-md border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-600 hover:border-slate-300 hover:text-slate-900"
                            >
                              {ar.quotations.viewButton}
                            </Link>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
