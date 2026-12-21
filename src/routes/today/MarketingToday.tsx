import { Link, useNavigate } from 'react-router-dom';
import { t } from '../../i18n';
import { fillTemplate } from '../../lib/template';
import { formatPercent } from '../../lib/format';
import { formatSourceLabel } from '../../lib/options';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { locale } from '../../lib/locale';
import { useNow } from '../../features/reminders/useNow';
import { useMarketingTodayQuery } from '../../features/today/queries';
import { QUIET_DAYS, MARKETING_HISTORY_DAYS } from '../../features/today/marketing';
import { cairoDaysSince } from '../../features/today/reasons';
import { Button } from '../../components/ui/Button';
import { StatStrip } from '../../components/ui/StatStrip';
import { PlusIcon, UploadIcon } from '../../components/ui/Icons';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';

const dayFormatter = new Intl.DateTimeFormat(locale(), {
  timeZone: 'Africa/Cairo',
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

function sourceLabel(source: string | null): string {
  return source ? formatSourceLabel(source) : t.today.marketing.noSource;
}

/**
 * شاشة النهاردة للماركتنج.
 *
 * The same screen as the rep's, for a different job. A rep opens النهاردة to be told who to call;
 * the marketing desk opens it to be told what its own work did — how many leads came in today and
 * from which channel, which of them are sitting unowned, which ones nobody has picked up since
 * they arrived, and which sources actually convert. There is no call list here and no money: this
 * desk's day ends where the lead is handed over.
 */
export function MarketingToday() {
  const now = useNow(60_000);
  const navigate = useNavigate();
  const query = useMarketingTodayQuery(now);

  const summary = query.data?.summary;
  const unowned = query.data?.unowned;
  const quiet = query.data?.quiet;
  const sources = summary?.sources ?? [];

  function sectionError(error: unknown) {
    if (isPermissionError(error)) return <NoPermissionState />;
    return <ErrorState message={mapErrorToArabic(error)} onRetry={() => void query.refetch()} />;
  }

  return (
    <section className="mx-auto w-full max-w-3xl space-y-3.5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-slate-900">{t.today.title}</h2>
          <p className="truncate text-xs text-slate-500">{dayFormatter.format(now)}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => navigate('/leads/import')}>
            <UploadIcon className="h-3.5 w-3.5" />
            {t.leadsImport.openButton}
          </Button>
          <Button size="sm" onClick={() => navigate('/leads/new')}>
            <PlusIcon />
            {t.leads.addButton}
          </Button>
        </div>
      </div>

      <StatStrip
        items={[
          {
            label: t.today.marketing.stripEnteredToday,
            value: summary ? summary.enteredToday : '—',
            tone: summary && summary.enteredToday > 0 ? 'blue' : 'slate',
          },
          {
            label: t.today.marketing.stripUnowned,
            value: unowned ? unowned.count : '—',
            tone: unowned && unowned.count > 0 ? 'rose' : 'slate',
          },
          {
            label: fillTemplate(t.today.marketing.stripQuiet, { days: QUIET_DAYS }),
            value: quiet ? quiet.count : '—',
            tone: quiet && quiet.count > 0 ? 'rose' : 'slate',
          },
        ]}
      />

      {query.isLoading ? <LoadingState /> : null}
      {query.isError ? sectionError(query.error) : null}

      {query.isSuccess ? (
        <>
          {/* 1. What came in, and from where. The table is the screen: one row per channel,
              today's entries first, and how that channel has converted over the window. */}
          <section className="space-y-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                {t.today.marketing.sectionSources}
              </h3>
              <span className="hidden text-[11px] text-slate-500 sm:inline">
                {fillTemplate(t.today.marketing.sectionSourcesHint, {
                  days: MARKETING_HISTORY_DAYS,
                })}
              </span>
            </div>

            {sources.length === 0 ? (
              <p className="crm-card rounded-xl p-3 text-xs text-slate-500">
                {t.today.marketing.emptySources}
              </p>
            ) : (
              <div className="crm-card overflow-hidden rounded-xl">
                <div className="flex items-center gap-2 border-b border-slate-100 bg-slate-50/60 px-3 py-2 text-[11px] font-semibold text-slate-500">
                  <span className="min-w-0 flex-1">{t.today.marketing.columnSource}</span>
                  <span className="w-16 shrink-0 text-end">{t.today.marketing.columnToday}</span>
                  <span className="w-20 shrink-0 text-end">{t.today.marketing.columnWon}</span>
                  <span className="w-16 shrink-0 text-end">
                    {t.today.marketing.columnConversion}
                  </span>
                </div>
                {sources.map((row) => (
                  <div
                    key={row.source ?? 'none'}
                    className="flex items-center gap-2 border-b border-slate-100 px-3 py-2.5 last:border-b-0"
                  >
                    <span className="min-w-0 flex-1 truncate text-xs font-medium text-slate-800">
                      {sourceLabel(row.source)}
                    </span>
                    <span className="w-16 shrink-0 text-end text-xs font-bold text-slate-900 tabular-nums">
                      {row.enteredToday}
                    </span>
                    {/* LTR on purpose: «1 / 6» in an RTL paragraph renders as «6 / 1», and the
                        won figure is the one that must not move. */}
                    <span
                      dir="ltr"
                      className="w-20 shrink-0 text-end text-xs text-slate-500 tabular-nums"
                    >
                      {row.won} / {row.total}
                    </span>
                    <span className="w-16 shrink-0 text-end text-xs font-semibold text-blue-700 tabular-nums">
                      {formatPercent(row.conversionPercent)}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {summary?.truncated ? (
              <p className="px-1 text-[11px] text-amber-700">
                {fillTemplate(t.today.marketing.truncated, { count: summary.enteredInWindow })}
              </p>
            ) : null}
          </section>

          {/* 2. Leads nobody owns yet: the queue a manager has to clear. */}
          <section className="space-y-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                {t.today.marketing.sectionUnowned}
              </h3>
              <span className="hidden text-[11px] text-slate-500 sm:inline">
                {t.today.marketing.sectionUnownedHint}
              </span>
            </div>

            {unowned && unowned.rows.length === 0 ? (
              <p className="crm-card rounded-xl p-3 text-xs text-slate-500">
                {t.today.marketing.emptyUnowned}
              </p>
            ) : null}

            {(unowned?.rows ?? []).map((row) => (
              <article key={row.id} className="crm-card rounded-xl p-3">
                <div className="flex items-start justify-between gap-2">
                  <Link
                    to={`/leads/${row.id}`}
                    className="min-w-0 truncate text-sm font-bold text-slate-900 hover:text-blue-600"
                  >
                    {row.name}
                  </Link>
                  <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                    {sourceLabel(row.source)}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  {cairoDaysSince(row.createdAt, now) === 0
                    ? t.today.marketing.enteredToday
                    : fillTemplate(t.today.marketing.enteredDaysAgo, {
                        days: cairoDaysSince(row.createdAt, now),
                      })}
                </p>
              </article>
            ))}

            {unowned && unowned.count > unowned.rows.length ? (
              <p className="px-1 text-[11px] text-slate-500">
                {fillTemplate(t.today.marketing.moreUnowned, {
                  count: unowned.count - unowned.rows.length,
                })}{' '}
                <Link to="/leads" className="font-semibold text-blue-600 hover:underline">
                  {t.today.openLeads}
                </Link>
              </p>
            ) : null}
          </section>

          {/* 3. Entered and then forgotten: still `new` three days later. */}
          <section className="space-y-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">{t.today.marketing.sectionQuiet}</h3>
              <span className="hidden text-[11px] text-slate-500 sm:inline">
                {fillTemplate(t.today.marketing.sectionQuietHint, { days: QUIET_DAYS })}
              </span>
            </div>

            {quiet && quiet.rows.length === 0 ? (
              <p className="crm-card rounded-xl p-3 text-xs text-slate-500">
                {t.today.marketing.emptyQuiet}
              </p>
            ) : null}

            {(quiet?.rows ?? []).map((row) => (
              <article key={row.id} className="crm-card rounded-xl p-3">
                <div className="flex items-start justify-between gap-2">
                  <Link
                    to={`/leads/${row.id}`}
                    className="min-w-0 truncate text-sm font-bold text-slate-900 hover:text-blue-600"
                  >
                    {row.name}
                  </Link>
                  <span className="shrink-0 text-[11px] font-semibold text-amber-900 tabular-nums">
                    {fillTemplate(t.today.marketing.quietDays, {
                      days: cairoDaysSince(row.createdAt, now),
                    })}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">{sourceLabel(row.source)}</p>
              </article>
            ))}

            {quiet && quiet.count > quiet.rows.length ? (
              <p className="px-1 text-[11px] text-slate-500">
                {fillTemplate(t.today.marketing.moreQuiet, {
                  count: quiet.count - quiet.rows.length,
                })}{' '}
                <Link to="/leads" className="font-semibold text-blue-600 hover:underline">
                  {t.today.openLeads}
                </Link>
              </p>
            ) : null}
          </section>
        </>
      ) : null}
    </section>
  );
}
