import { useMemo, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import { countPhrase } from '../../lib/plural';
import { formatCairoDate, formatCairoDateTime, formatMoneyEGP } from '../../lib/format';
import { formatActivityKind } from '../../lib/options';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { useNow } from '../../features/reminders/useNow';
import { todayInCairo } from '../../features/invoices/status';
import { monthBounds, monthKeyOf, monthLabel, shiftMonthKey } from '../../features/forecast/month';
import { useTeamQuery } from '../../features/team/queries';
import { lastActivityText } from '../../features/performance/report';
import { useMemberWorkQuery, useTeamPerformanceQuery } from '../../features/performance/queries';
import { historyFor, toTeamRows } from '../../features/performance/ranking';
import { rankByScore, scoreTeam } from '../../features/performance/score';
import { ScoreCard } from './PerformanceScore';
import { memberHistoryMatrix, matrixToCsvBlob } from '../../features/performance/report';
import { useStagesQuery } from '../../features/deals/queries';
import { initialOf } from '../../features/activities/authors';
import { downloadBlob } from '../../features/accounting/files';
import { LeadStatusBadge, RoleBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ArrowBackIcon } from '../../components/ui/Icons';
import { useToast } from '../../components/ui/useToast';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  NoPermissionState,
} from '../../components/ui/StateView';

function Tile({
  label,
  value,
  hint,
  alert = false,
}: {
  label: string;
  value: ReactNode;
  hint: string;
  alert?: boolean;
}) {
  return (
    <div className="crm-card rounded-xl border-t-3 border-t-slate-200 p-4">
      <p className="text-[11px] font-semibold text-slate-500">{label}</p>
      <p
        className={`mt-1 text-xl font-bold tabular-nums ${alert ? 'text-rose-600' : 'text-slate-900'}`}
      >
        {value}
      </p>
      <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{hint}</p>
    </div>
  );
}

function Section({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <div className="crm-card overflow-hidden rounded-xl">
      <div className="border-b border-slate-100 px-4 py-3">
        <h2 className="text-sm font-bold text-slate-900">{title}</h2>
        <p className="text-[11px] text-slate-500">{hint}</p>
      </div>
      {children}
    </div>
  );
}

function Row({ children }: { children: ReactNode }) {
  return <div className="border-t border-slate-100 px-4 py-2.5 first:border-t-0">{children}</div>;
}

export function MemberPerformancePage() {
  const { userId } = useParams<{ userId: string }>();
  const now = useNow(60_000);
  const { notify } = useToast();
  const [monthKey, setMonthKey] = useState(() => monthKeyOf(now));
  const bounds = useMemo(() => monthBounds(monthKey), [monthKey]);
  const todayKey = todayInCairo(now);

  const performanceQuery = useTeamPerformanceQuery(bounds.fromKey, bounds.toKey, todayKey);
  const teamQuery = useTeamQuery();
  const workQuery = useMemberWorkQuery(userId, now.toISOString());
  const stagesQuery = useStagesQuery();

  const rows = useMemo(
    () => toTeamRows(performanceQuery.data, teamQuery.data, now, ar.performance.unnamed),
    [performanceQuery.data, teamQuery.data, now]
  );
  const scores = useMemo(() => scoreTeam(rows), [rows]);
  const ranked = useMemo(() => rankByScore(rows, scores), [rows, scores]);
  const member = ranked.find((row) => row.userId === userId) ?? null;
  const history = useMemo(
    () => historyFor(performanceQuery.data, userId ?? ''),
    [performanceQuery.data, userId]
  );
  const stages = stagesQuery.data ?? [];

  if (performanceQuery.isLoading || teamQuery.isLoading || workQuery.isLoading) {
    return <LoadingState />;
  }

  const error = performanceQuery.error ?? teamQuery.error ?? workQuery.error;
  if (error) {
    if (isPermissionError(error)) return <NoPermissionState />;
    return (
      <ErrorState
        message={mapErrorToArabic(error)}
        onRetry={() => {
          void performanceQuery.refetch();
          void workQuery.refetch();
        }}
      />
    );
  }

  if (!member) {
    return (
      <section className="space-y-5">
        <Link
          to="/team/performance"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:underline"
        >
          <ArrowBackIcon />
          {ar.performance.member.back}
        </Link>
        <EmptyState message={ar.performance.member.notFound} />
      </section>
    );
  }

  const work = workQuery.data;
  const summary =
    member.dealsWon === 0 && member.achievedPct === null
      ? fillTemplate(ar.performance.member.summaryNoDeals, {
          name: member.name,
          month: monthLabel(monthKey),
        })
      : member.achievedPct === null
        ? fillTemplate(ar.performance.member.summaryNoTarget, {
            name: member.name,
            month: monthLabel(monthKey),
            deals: countPhrase(member.dealsWon, ar.performance.plural.deals),
            value: formatMoneyEGP(member.wonMinor),
          })
        : fillTemplate(ar.performance.member.summary, {
            name: member.name,
            month: monthLabel(monthKey),
            percent: member.achievedPct,
            deals: countPhrase(member.dealsWon, ar.performance.plural.deals),
            value: formatMoneyEGP(member.wonMinor),
          });
  const lateLine =
    member.followupsOverdue > 0
      ? fillTemplate(ar.performance.member.lateLine, {
          count: countPhrase(member.followupsOverdue, ar.performance.plural.followups),
        })
      : ar.performance.member.lateLineNone;

  function exportMemberReport() {
    if (!member) return;
    try {
      const safeName = member.name.replace(/[\\/:*?"<>|]/g, '').trim();
      downloadBlob(
        matrixToCsvBlob(memberHistoryMatrix(history)),
        `${ar.performance.report.fileBase}-${safeName}-${monthKey}.csv`
      );
      notify(ar.performance.report.exported);
    } catch {
      notify(ar.performance.report.exportFailed);
    }
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Link
          to="/team/performance"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:underline"
        >
          <ArrowBackIcon />
          {ar.performance.member.back}
        </Link>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            variant="secondary"
            size="sm"
            aria-label={ar.performance.monthPrev}
            onClick={() => setMonthKey((key) => shiftMonthKey(key, -1))}
          >
            <span className="rtl:-scale-x-100">›</span>
          </Button>
          <span className="min-w-28 text-center text-sm font-bold text-slate-900">
            {monthLabel(monthKey)}
          </span>
          <Button
            variant="secondary"
            size="sm"
            aria-label={ar.performance.monthNext}
            onClick={() => setMonthKey((key) => shiftMonthKey(key, 1))}
          >
            <span className="rtl:-scale-x-100">‹</span>
          </Button>
          {monthKey !== monthKeyOf(now) ? (
            <Button variant="ghost" size="sm" onClick={() => setMonthKey(monthKeyOf(now))}>
              {ar.performance.monthNow}
            </Button>
          ) : null}
        </div>
      </div>

      <div className="crm-card rounded-xl p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-lg font-bold text-white">
            {initialOf(member.name)}
          </span>
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-lg font-bold text-slate-900">{member.name}</h1>
              {member.role ? <RoleBadge role={member.role} /> : null}
              <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-600 tabular-nums">
                {fillTemplate(ar.performance.member.rankLabel, {
                  rank: member.rank,
                  count: ranked.length,
                })}
              </span>
            </div>
            <p className="text-xs leading-relaxed text-slate-600">{summary}</p>
            <p className="text-xs leading-relaxed text-slate-500">{lateLine}</p>
          </div>
          <Button variant="secondary" size="sm" onClick={exportMemberReport}>
            {ar.performance.member.exportButton}
          </Button>
        </div>
      </div>

      <ScoreCard score={scores.get(member.userId)} rank={member.rank} count={ranked.length} />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Tile
          label={ar.performance.statLeads}
          value={String(member.leadsOwned)}
          hint={fillTemplate(ar.performance.statLeadsHint, {
            count: member.leadsTouched,
            month: monthLabel(monthKey),
          })}
        />
        <Tile
          label={ar.performance.statFollowups}
          value={String(member.followupsDue)}
          hint={
            member.followupsOverdue > 0
              ? fillTemplate(ar.performance.statFollowupsHint, { count: member.followupsOverdue })
              : ar.performance.statFollowupsNone
          }
          alert={member.followupsOverdue > 0}
        />
        <Tile
          label={ar.performance.statDeals}
          value={String(member.dealsOpen)}
          hint={fillTemplate(ar.performance.statDealsHint, { count: member.dealsWon })}
        />
        <Tile
          label={ar.performance.targetLabel}
          value={member.achievedPct === null ? ar.performance.targetNone : `${member.achievedPct}%`}
          hint={
            member.targetMinor > 0
              ? formatMoneyEGP(member.targetMinor)
              : ar.performance.achievedNone
          }
        />
      </div>

      {work && work.late.length > 0 ? (
        <Section title={ar.performance.member.lateTitle} hint={ar.performance.member.lateHint}>
          {work.late.map((activity) => (
            <Row key={activity.id}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-slate-800">
                    {activity.subject}
                  </p>
                  <p className="text-[11px] text-slate-400">{formatActivityKind(activity.kind)}</p>
                </div>
                <span className="shrink-0 text-[11px] font-semibold text-rose-600">
                  {fillTemplate(ar.performance.member.dueLate, {
                    when: formatCairoDateTime(activity.due_at),
                  })}
                </span>
              </div>
            </Row>
          ))}
        </Section>
      ) : null}

      <Section
        title={ar.performance.member.workTitle}
        hint={fillTemplate(ar.performance.member.workHint, {
          actions: countPhrase(work?.work.length ?? 0, ar.performance.plural.actions),
          // The same fact the roster prints, from the same field: the member's last movement,
          // whichever of a task, a lead or a deal it was.
          when: lastActivityText(member, now),
        })}
      >
        {!work || work.work.length === 0 ? (
          <div className="p-4">
            <EmptyState
              message={fillTemplate(ar.performance.member.workEmpty, {
                when: lastActivityText(member, now),
              })}
            />
          </div>
        ) : (
          work.work.map((activity) => (
            <Row key={activity.id}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-slate-800">
                    {activity.subject}
                  </p>
                  <p className="text-[11px] text-slate-400">{formatActivityKind(activity.kind)}</p>
                </div>
                <span className="shrink-0 text-[11px] text-slate-500 tabular-nums">
                  {activity.completed_at
                    ? fillTemplate(ar.performance.member.doneAt, {
                        when: formatCairoDateTime(activity.completed_at),
                      })
                    : activity.due_at
                      ? fillTemplate(ar.performance.member.dueOpen, {
                          when: formatCairoDateTime(activity.due_at),
                        })
                      : formatCairoDateTime(activity.created_at)}
                </span>
              </div>
            </Row>
          ))
        )}
      </Section>

      <Section
        title={ar.performance.member.leadsTitle}
        hint={fillTemplate(ar.performance.member.leadsHint, {
          leads: countPhrase(work?.leads.length ?? 0, ar.performance.plural.leads),
        })}
      >
        {!work || work.leads.length === 0 ? (
          <div className="p-4">
            <EmptyState message={ar.performance.member.leadsEmpty} />
          </div>
        ) : (
          work.leads.map((lead) => (
            <Row key={lead.id}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="truncate text-xs font-semibold text-slate-800">{lead.name}</span>
                  <LeadStatusBadge status={lead.status} />
                </div>
                <span className="shrink-0 text-[11px] text-slate-400 tabular-nums">
                  {formatCairoDate(lead.updated_at)}
                </span>
              </div>
            </Row>
          ))
        )}
      </Section>

      <Section
        title={ar.performance.member.dealsTitle}
        hint={fillTemplate(ar.performance.member.dealsHint, {
          deals: countPhrase(work?.deals.length ?? 0, ar.performance.plural.deals),
        })}
      >
        {!work || work.deals.length === 0 ? (
          <div className="p-4">
            <EmptyState message={ar.performance.member.dealsEmpty} />
          </div>
        ) : (
          work.deals.map((deal) => {
            const stage = stages.find((item) => item.id === deal.stage_id);
            return (
              <Row key={deal.id}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-800">{deal.title}</p>
                    <p className="text-[11px] text-slate-400">
                      {stage?.name ?? ar.performance.member.noStage}
                    </p>
                  </div>
                  <span className="shrink-0 text-[11px] font-semibold text-slate-600 tabular-nums">
                    {formatMoneyEGP(deal.amount_minor)}
                  </span>
                </div>
              </Row>
            );
          })
        )}
      </Section>

      <Section title={ar.performance.member.historyTitle} hint={ar.performance.member.historyHint}>
        {history.length === 0 ? (
          <div className="p-4">
            <EmptyState message={ar.performance.member.historyEmpty} />
          </div>
        ) : (
          history.map((point) => (
            <Row key={point.month}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800">
                  {monthLabel(point.month)}
                </span>
                <span className="text-[11px] text-slate-500 tabular-nums">
                  {fillTemplate(ar.performance.member.historyLeadsValue, {
                    count: point.leadsTouched,
                  })}
                  {' · '}
                  {fillTemplate(ar.performance.member.historyWonValue, {
                    deals: countPhrase(point.dealsWon, ar.performance.plural.deals),
                    value: formatMoneyEGP(point.wonMinor),
                  })}
                </span>
              </div>
              {point.achievedPct !== null ? (
                <div className="mt-1.5 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${
                        point.achievedPct >= 100
                          ? 'bg-emerald-500'
                          : point.achievedPct >= 60
                            ? 'bg-blue-500'
                            : 'bg-amber-500'
                      }`}
                      style={{ width: `${Math.max(0, Math.min(100, point.achievedPct))}%` }}
                    />
                  </div>
                  <span className="shrink-0 text-[11px] font-semibold text-slate-500 tabular-nums">
                    {fillTemplate(ar.performance.achievedValue, { percent: point.achievedPct })}
                  </span>
                </div>
              ) : null}
            </Row>
          ))
        )}
      </Section>
    </section>
  );
}
