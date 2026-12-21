import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { t } from '../../i18n';
import { fillTemplate } from '../../lib/template';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatMoneyEGP } from '../../lib/format';
import { canManageTenant, canWriteBusiness } from '../../features/auth/permissions';
import { useTeamQuery } from '../../features/team/queries';
import { nameIndex } from '../../features/team/names';
import { useNow } from '../../features/reminders/useNow';
import { locale } from '../../lib/locale';
import {
  useOverdueInvoicesQuery,
  useStalledDealsQuery,
  useTodayLeadsQuery,
} from '../../features/today/queries';
import {
  TODAY_OUTCOMES,
  useLogContactMutation,
  type LogContactTarget,
  type TodayOutcome,
} from '../../features/today/mutations';
import {
  describeDealStill,
  describeInvoiceReason,
  describeReason,
} from '../../features/today/reasons';
import { WhatsAppLauncher } from '../../components/whatsapp/WhatsAppLauncher';
import { Button } from '../../components/ui/Button';
import { Sheet } from '../../components/ui/Sheet';
import { StatStrip } from '../../components/ui/StatStrip';
import { Textarea } from '../../components/ui/Input';
import { useToast } from '../../components/ui/useToast';
import { CheckIcon, PhoneIcon } from '../../components/ui/Icons';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';
import { MarketingToday } from './MarketingToday';

const dayFormatter = new Intl.DateTimeFormat(locale(), {
  timeZone: 'Africa/Cairo',
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

function telHref(phone: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/[^0-9+]/g, '');
  return digits.length >= 8 ? `tel:${digits}` : null;
}

/**
 * شاشة النهاردة: the work of one day, in the order it should be done.
 *
 * A broker opens this before anything else, so it answers one question and stops: who do I
 * call, and why. The three lists are the three things that go wrong on a lead, a deal and an
 * invoice — nobody followed up, nothing moved, nobody chased the money — and every row carries
 * the fact that put it there, read from the records themselves. There is no row without a
 * reason: a client whose history holds nothing to act on is not on the list, because a
 * worklist full of «لم يتم التواصل» is a list nobody trusts.
 */
export function TodayPage({
  tenantRole,
  currentUserId,
}: {
  tenantRole: string | null;
  currentUserId: string | null;
}) {
  // النهاردة means a different morning to each desk, and the marketing desk's is the entry side:
  // what came in, from where, and what is still waiting. It has no call list and no money on it,
  // so it is its own screen rather than a variant of the rep's. The split is here, above every
  // hook, so neither screen ever renders with the other's hook order.
  if (tenantRole === 'marketing') return <MarketingToday />;
  return <WorkTodayPage tenantRole={tenantRole} currentUserId={currentUserId} />;
}

function WorkTodayPage({
  tenantRole,
  currentUserId,
}: {
  tenantRole: string | null;
  currentUserId: string | null;
}) {
  const { notify } = useToast();
  const now = useNow(60_000);
  const canWrite = canWriteBusiness(tenantRole);
  const canSeeTeam = canManageTenant(tenantRole);
  // A manager opens this screen to see the team's day, not his own: a home page that lists the
  // owner's five calls is a home page he has to click away from every morning. The toggle still
  // goes back to «عليّا» in one tap, and a rep — who has no team to look at — stays on his own.
  const [scope, setScope] = useState<'mine' | 'team'>(canSeeTeam ? 'team' : 'mine');
  const agentId = canSeeTeam && scope === 'team' ? null : currentUserId;

  const leadsQuery = useTodayLeadsQuery(agentId, now);
  const dealsQuery = useStalledDealsQuery(agentId, now);
  const invoicesQuery = useOverdueInvoicesQuery(now);
  const teamQuery = useTeamQuery();
  const names = useMemo(() => nameIndex(teamQuery.data ?? []), [teamQuery.data]);

  const logContact = useLogContactMutation();
  const [logTarget, setLogTarget] = useState<LogContactTarget | null>(null);
  const [outcome, setOutcome] = useState<TodayOutcome>('answered');
  const [note, setNote] = useState('');
  const [logError, setLogError] = useState<string | null>(null);

  const leadRows = leadsQuery.data?.rows ?? [];
  const dueCount = leadsQuery.data?.dueCount ?? 0;
  const dealRows = dealsQuery.data ?? [];
  const invoiceRows = invoicesQuery.data ?? [];

  function openLog(target: LogContactTarget) {
    setLogTarget(target);
    setOutcome('answered');
    setNote('');
    setLogError(null);
  }

  async function submitLog() {
    if (!logTarget) return;
    setLogError(null);
    try {
      await logContact.mutateAsync({ target: logTarget, outcome, note });
      notify(t.today.logged);
      setLogTarget(null);
    } catch {
      setLogError(t.today.logFailed);
    }
  }

  const scopeToggle = canSeeTeam ? (
    <div className="inline-flex shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-2xs">
      {(['mine', 'team'] as const).map((option) => (
        <button
          key={option}
          type="button"
          onClick={() => setScope(option)}
          aria-pressed={scope === option}
          className={`h-8 px-3 text-xs font-medium transition-colors ${
            scope === option ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          {option === 'mine' ? t.today.scopeMine : t.today.scopeTeam}
        </button>
      ))}
    </div>
  ) : null;

  function sectionError(error: unknown, retry: () => void) {
    if (isPermissionError(error)) return <NoPermissionState />;
    return <ErrorState message={mapErrorToArabic(error)} onRetry={retry} />;
  }

  return (
    // A worklist reads in one column: on a desktop the same rows stretched across the whole
    // width put the name and the phone a hand apart, so the column stops at a comfortable line.
    <section className="mx-auto w-full max-w-3xl space-y-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-slate-900">{t.today.title}</h2>
          <p className="truncate text-xs text-slate-500">{dayFormatter.format(now)}</p>
        </div>
        {scopeToggle}
      </div>

      <StatStrip
        items={[
          {
            label: t.today.stripLeads,
            value: leadsQuery.isSuccess ? dueCount : '—',
            tone: dueCount > 0 ? 'rose' : 'slate',
          },
          {
            label: t.today.stripDeals,
            value: dealsQuery.isSuccess ? dealRows.length : '—',
            tone: 'slate',
          },
          {
            label: t.today.stripInvoices,
            value: invoicesQuery.isSuccess ? invoiceRows.length : '—',
            tone: 'blue',
          },
        ]}
      />

      {/* 1. The five calls. This is the screen; everything under it is the rest of the day. */}
      <section className="space-y-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900">{t.today.sectionLeads}</h3>
          <span className="hidden text-[11px] text-slate-500 sm:inline">
            {t.today.sectionLeadsHint}
          </span>
        </div>

        {leadsQuery.isLoading ? <LoadingState /> : null}
        {leadsQuery.isError
          ? sectionError(leadsQuery.error, () => void leadsQuery.refetch())
          : null}

        {leadsQuery.isSuccess && leadRows.length === 0 ? (
          <p className="crm-card rounded-xl p-3 text-xs text-slate-500">{t.today.emptyLeads}</p>
        ) : null}

        {leadRows.map((row, index) => {
          const tel = telHref(row.phone);
          return (
            <article key={row.leadId} className="crm-card rounded-xl p-3">
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-900 text-[11px] font-bold text-white tabular-nums">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <Link
                    to={`/leads/${row.leadId}`}
                    className="block truncate text-sm font-bold text-slate-900 hover:text-blue-600"
                  >
                    {row.name}
                  </Link>
                  <span className="mt-1 inline-block max-w-full rounded-md border border-amber-200/70 bg-amber-50/70 px-1.5 py-0.5 text-start align-top text-[11px] font-semibold leading-snug text-amber-900">
                    {describeReason(row.reason)}
                  </span>
                  <p className="mt-1 truncate text-[11px] text-slate-400">
                    {names.get(row.ownerId ?? '') ?? ''}
                  </p>
                </div>
                {tel ? (
                  <a
                    href={tel}
                    aria-label={fillTemplate(t.today.callAria, { name: row.name })}
                    className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-700 tabular-nums"
                    dir="ltr"
                  >
                    <PhoneIcon className="h-3.5 w-3.5" />
                    {row.phone}
                  </a>
                ) : (
                  <span className="shrink-0 text-[11px] text-slate-400">{t.today.noPhone}</span>
                )}
              </div>

              {canWrite ? (
                <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5">
                  <WhatsAppLauncher
                    target={row.wa}
                    aiRecord={null}
                    initialTemplateKey={row.templateKey}
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => openLog({ kind: 'lead', id: row.leadId, name: row.name })}
                  >
                    <CheckIcon />
                    {t.today.logAction}
                  </Button>
                </div>
              ) : null}
            </article>
          );
        })}

        {dueCount > leadRows.length ? (
          <p className="px-1 text-[11px] text-slate-500">
            {fillTemplate(t.today.moreLeads, { count: dueCount - leadRows.length })}{' '}
            <Link to="/leads" className="font-semibold text-blue-600 hover:underline">
              {t.today.openLeads}
            </Link>
          </p>
        ) : null}
      </section>

      {/* 2. Deals nothing has moved. */}
      <section className="space-y-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900">{t.today.sectionDeals}</h3>
          <span className="hidden text-[11px] text-slate-500 sm:inline">
            {t.today.sectionDealsHint}
          </span>
        </div>

        {dealsQuery.isLoading ? <LoadingState /> : null}
        {dealsQuery.isError
          ? sectionError(dealsQuery.error, () => void dealsQuery.refetch())
          : null}

        {dealsQuery.isSuccess && dealRows.length === 0 ? (
          <p className="crm-card rounded-xl p-3 text-xs text-slate-500">{t.today.emptyDeals}</p>
        ) : null}

        {dealRows.map((row) => (
          <article key={row.dealId} className="crm-card rounded-xl p-3">
            <div className="flex items-start justify-between gap-2">
              <Link
                to={`/deals/${row.dealId}`}
                className="min-w-0 truncate text-sm font-bold text-slate-900 hover:text-blue-600"
              >
                {row.title}
              </Link>
              <span className="shrink-0 text-xs font-bold text-blue-600 tabular-nums">
                {formatMoneyEGP(row.amountMinor)}
              </span>
            </div>
            <p className="mt-1 text-[11px] font-semibold text-amber-900">
              {describeDealStill(row.daysStill)}
            </p>
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                {row.stageName}
              </span>
              <div className="flex items-center gap-2">
                <Link
                  to={`/deals/${row.dealId}`}
                  className="text-[11px] font-semibold text-blue-600 hover:underline"
                >
                  {t.today.openDeal}
                </Link>
                {canWrite ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      openLog({ kind: 'deal', id: row.dealId, name: row.title, dealId: row.dealId })
                    }
                  >
                    <CheckIcon />
                    {t.today.logAction}
                  </Button>
                ) : null}
              </div>
            </div>
          </article>
        ))}
      </section>

      {/* 3. The money that is late. */}
      <section className="space-y-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900">{t.today.sectionInvoices}</h3>
          <span className="hidden text-[11px] text-slate-500 sm:inline">
            {t.today.sectionInvoicesHint}
          </span>
        </div>

        {invoicesQuery.isLoading ? <LoadingState /> : null}
        {invoicesQuery.isError
          ? sectionError(invoicesQuery.error, () => void invoicesQuery.refetch())
          : null}

        {invoicesQuery.isSuccess && invoiceRows.length === 0 ? (
          <p className="crm-card rounded-xl p-3 text-xs text-slate-500">{t.today.emptyInvoices}</p>
        ) : null}

        {invoiceRows.map((row) => {
          const tel = telHref(row.wa.phones[0] ?? row.wa.phones[1] ?? null);
          return (
            <article key={row.key} className="crm-card rounded-xl p-3">
              <div className="flex items-start justify-between gap-2">
                <p className="min-w-0 truncate text-sm font-bold text-slate-900">{row.name}</p>
                <span className="shrink-0 text-xs font-bold text-rose-600 tabular-nums">
                  {formatMoneyEGP(row.outstandingMinor)}
                </span>
              </div>
              <p className="mt-1 text-[11px] font-semibold text-amber-900">
                {describeInvoiceReason(row.invoiceNumber, row.daysLate, row.invoiceCount)}
              </p>
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                {tel ? (
                  <a
                    href={tel}
                    aria-label={fillTemplate(t.today.callAria, { name: row.name })}
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-700 tabular-nums"
                    dir="ltr"
                  >
                    <PhoneIcon className="h-3.5 w-3.5" />
                    {row.wa.phones[0] ?? row.wa.phones[1]}
                  </a>
                ) : (
                  <span className="text-[11px] text-slate-400">{t.today.noPhone}</span>
                )}
                {canWrite ? (
                  <div className="flex items-center gap-2">
                    <WhatsAppLauncher
                      target={row.wa}
                      aiRecord={null}
                      initialTemplateKey="reminder"
                    />
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        openLog({
                          kind: 'invoice',
                          id: row.wa.recordId,
                          name: row.name,
                          dealId: row.wa.dealId,
                          contactId: row.wa.contactId,
                          companyId: row.wa.companyId,
                          invoiceNumber: row.invoiceNumber,
                        })
                      }
                    >
                      <CheckIcon />
                      {t.today.logAction}
                    </Button>
                  </div>
                ) : null}
              </div>
            </article>
          );
        })}
      </section>

      <Sheet
        open={logTarget !== null}
        title={t.today.logTitle}
        subtitle={logTarget ? `${logTarget.name} · ${t.today.logBody}` : undefined}
        onClose={() => setLogTarget(null)}
        footer={
          <div className="flex w-full items-center justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setLogTarget(null)}>
              {t.common.cancel}
            </Button>
            <Button size="sm" disabled={logContact.isPending} onClick={() => void submitLog()}>
              {logContact.isPending ? t.today.logSaving : t.today.logSave}
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold text-slate-500">{t.today.outcomeLabel}</p>
            <div className="flex flex-wrap gap-2">
              {TODAY_OUTCOMES.map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={outcome === option}
                  onClick={() => setOutcome(option)}
                  className={`inline-flex h-8 items-center rounded-lg border px-3 text-xs transition-all active:scale-95 ${
                    outcome === option
                      ? 'border-blue-600 bg-blue-600 font-semibold text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300'
                  }`}
                >
                  {t.today.outcomes[option]}
                </button>
              ))}
            </div>
          </div>
          <Textarea
            label={t.today.noteLabel}
            rows={3}
            value={note}
            placeholder={t.today.notePlaceholder}
            onChange={(event) => setNote(event.target.value)}
          />
          {logError ? (
            <p className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-[11px] font-medium text-rose-700">
              {logError}
            </p>
          ) : null}
        </div>
      </Sheet>
    </section>
  );
}
