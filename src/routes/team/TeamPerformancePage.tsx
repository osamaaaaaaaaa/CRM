import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import { countPhrase } from '../../lib/plural';
import { formatMoneyEGP } from '../../lib/format';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { useNow } from '../../features/reminders/useNow';
import { todayInCairo } from '../../features/invoices/status';
import { monthBounds, monthKeyOf, monthLabel, shiftMonthKey } from '../../features/forecast/month';
import { useTeamQuery } from '../../features/team/queries';
import { personName } from '../../features/team/names';
import { useTeamPerformanceQuery } from '../../features/performance/queries';
import {
  activityLeader,
  idleMembers,
  otherMetricLeader,
  toTeamRows,
} from '../../features/performance/ranking';
import { rankByScore, scoreTeam, topMoverLabel, type Score } from '../../features/performance/score';
import { IDLE_AFTER_DAYS } from '../../features/performance/types';
import type { RankedMember, TeamMemberPerformance } from '../../features/performance/types';
import { lastActivityText } from '../../features/performance/report';
import { ScoreChip, WeightsCard } from './PerformanceScore';
import { initialOf } from '../../features/activities/authors';
import { RoleBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ReportsIcon } from '../../components/ui/Icons';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  NoPermissionState,
} from '../../components/ui/StateView';

/** The share of the target a member reached, drawn as the same bar the forecast uses. */
function TargetShare({ percent, targetMinor }: { percent: number | null; targetMinor: number }) {
  if (percent === null) {
    return <p className="text-[11px] text-slate-400">{ar.performance.achievedNone}</p>;
  }
  const capped = Math.max(0, Math.min(100, percent));
  const tone = percent >= 100 ? 'bg-emerald-500' : percent >= 60 ? 'bg-blue-500' : 'bg-amber-500';
  return (
    <div className="min-w-0 space-y-1">
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${capped}%` }} />
      </div>
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="font-semibold text-slate-600 tabular-nums">
          {fillTemplate(ar.performance.achievedValue, { percent })}
        </span>
        <span className="truncate text-slate-400 tabular-nums">{formatMoneyEGP(targetMinor)}</span>
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  hint,
  alert = false,
}: {
  label: string;
  value: string;
  hint?: string;
  alert?: boolean;
}) {
  return (
    <div className="min-w-0 space-y-0.5">
      <p className="text-[11px] font-medium text-slate-500">{label}</p>
      <p className={`text-sm font-bold tabular-nums ${alert ? 'text-rose-600' : 'text-slate-900'}`}>
        {value}
      </p>
      {hint ? <p className="truncate text-[11px] text-slate-400">{hint}</p> : null}
    </div>
  );
}

function idleText(row: TeamMemberPerformance): string {
  if (row.idleDays === null) return ar.performance.idleNever;
  return fillTemplate(ar.performance.idleFor, {
    days: countPhrase(row.idleDays, ar.performance.plural.days),
  });
}

function MemberRow({
  member,
  now,
  month,
  score,
}: {
  member: RankedMember;
  now: Date;
  month: string;
  score: Score | undefined;
}) {
  const rankTone =
    member.rank === 1
      ? 'border-amber-200 bg-amber-50 text-amber-700'
      : 'border-slate-200 bg-slate-50 text-slate-500';
  return (
    <Link
      to={`/team/performance/${member.userId}`}
      className={`block border-t border-slate-100 px-3.5 py-3.5 transition-colors first:border-t-0 hover:bg-slate-50/70 ${
        member.isIdle ? 'bg-amber-50/40' : ''
      }`}
    >
      <div className="flex items-start gap-2.5">
        <span
          className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border text-[11px] font-bold tabular-nums ${rankTone}`}
        >
          {member.rank}
        </span>
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-blue-100 bg-blue-50 text-xs font-bold text-blue-600">
          {initialOf(member.name)}
        </span>
        <div className="min-w-0 flex-1 space-y-2.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="truncate text-sm font-bold text-slate-900">{member.name}</span>
            <ScoreChip score={score} />
            {member.role ? <RoleBadge role={member.role} /> : null}
            {member.isIdle ? (
              <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
                {idleText(member)}
              </span>
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-x-3 gap-y-2.5 sm:grid-cols-4">
            <Stat
              label={ar.performance.statLeads}
              value={String(member.leadsOwned)}
              hint={fillTemplate(ar.performance.statLeadsHint, {
                count: member.leadsTouched,
                month,
              })}
            />
            <Stat
              label={ar.performance.statFollowups}
              value={String(member.followupsDue)}
              hint={
                member.followupsOverdue > 0
                  ? fillTemplate(ar.performance.statFollowupsHint, {
                      count: member.followupsOverdue,
                    })
                  : ar.performance.statFollowupsNone
              }
              alert={member.followupsOverdue > 0}
            />
            <Stat
              label={ar.performance.statDeals}
              value={String(member.dealsOpen)}
              hint={fillTemplate(ar.performance.statDealsHint, { count: member.dealsWon })}
            />
            <Stat
              label={ar.performance.statWinRate}
              value={member.winRatePct === null ? '—' : `${member.winRatePct}%`}
              hint={ar.performance.statWinRateHint}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <div className="w-full min-w-40 sm:w-56">
              <TargetShare percent={member.achievedPct} targetMinor={member.targetMinor} />
            </div>
            <p className="text-[11px] text-slate-500">
              {fillTemplate(ar.performance.lastActivity, {
                when: lastActivityText(member, now),
              })}
            </p>
          </div>
        </div>
      </div>
    </Link>
  );
}

export function TeamPerformancePage() {
  const now = useNow(60_000);
  const [monthKey, setMonthKey] = useState(() => monthKeyOf(now));
  const bounds = useMemo(() => monthBounds(monthKey), [monthKey]);
  const todayKey = todayInCairo(now);

  const performanceQuery = useTeamPerformanceQuery(bounds.fromKey, bounds.toKey, todayKey);
  const teamQuery = useTeamQuery();

  const rows = useMemo(
    () => toTeamRows(performanceQuery.data, teamQuery.data, now, ar.performance.unnamed),
    [performanceQuery.data, teamQuery.data, now]
  );
  const scores = useMemo(() => scoreTeam(rows), [rows]);
  // The roster is ordered by the published score, so a member's rank here is the same number
  // their own page prints, and it is the number the weights produce.
  const ranked = useMemo(() => rankByScore(rows, scores), [rows, scores]);
  const leader = useMemo(
    () => ranked.find((row) => (scores.get(row.userId)?.total ?? 0) > 0) ?? null,
    [ranked, scores]
  );
  // A team with work in it always has a most active person; «مفيش شغل» is only for a team
  // with nothing recorded at all.
  const mostActive = useMemo(() => activityLeader(rows), [rows]);
  const otherLeader = useMemo(() => otherMetricLeader(rows), [rows]);
  const idle = useMemo(() => idleMembers(rows), [rows]);

  // The roster is people, and it arrives first: names are on screen while the heavier figures
  // are still being counted, so a big team never means a blank page.
  if (teamQuery.isLoading) return <LoadingState />;

  if (performanceQuery.isLoading) {
    const waiting = (teamQuery.data ?? []).filter((member) => member.status === 'active');
    return (
      <section className="mx-auto max-w-5xl space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-lg font-bold text-slate-900">{ar.performance.title}</h1>
            <p className="text-xs text-slate-500">{ar.performance.subtitle}</p>
          </div>
        </div>
        <div className="crm-card rounded-xl p-4">
          <h2 className="text-sm font-bold text-slate-900">{ar.performance.rosterTitle}</h2>
          <p className="mt-0.5 text-xs text-slate-500">{ar.performance.loadingNumbers}</p>
          <ul className="mt-3 divide-y divide-slate-100">
            {waiting.map((member) => (
              <li key={member.user_id} className="flex items-center justify-between gap-2 py-2">
                <span className="truncate text-xs font-semibold text-slate-800">
                  {personName(member) || ar.performance.unnamed}
                </span>
                <span className="shrink-0 text-[11px] text-slate-400">
                  {ar.performance.calculating}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>
    );
  }

  const error = performanceQuery.error ?? teamQuery.error;
  if (error) {
    if (isPermissionError(error)) return <NoPermissionState />;
    return (
      <ErrorState
        message={mapErrorToArabic(error)}
        onRetry={() => {
          void performanceQuery.refetch();
          void teamQuery.refetch();
        }}
      />
    );
  }

  const leaderScore = leader === null ? undefined : scores.get(leader.userId);
  const highlightSentence =
    leader !== null && leaderScore !== undefined
      ? fillTemplate(ar.performance.score.leaderLine, {
          score: leaderScore.total,
          metric: topMoverLabel(leaderScore) ?? ar.performance.score.notEnough,
        })
      : mostActive === null
        ? null
        : fillTemplate(ar.performance.bestMostActive, {
            leads: countPhrase(mostActive.leadsTouched, ar.performance.plural.leads),
            followups: countPhrase(mostActive.followupsDue, ar.performance.plural.followups),
            when: lastActivityText(mostActive, now),
          });

  const highlight = leader ?? mostActive;

  const otherSentence =
    otherLeader === null
      ? null
      : leader !== null && otherLeader.userId === leader.userId
        ? ar.performance.bestOtherSame
        : fillTemplate(ar.performance.bestOther, {
            name: otherLeader.name,
            deals: countPhrase(otherLeader.dealsWon, ar.performance.plural.deals),
          });

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg font-bold text-slate-900">{ar.performance.title}</h1>
          <p className="text-xs text-slate-500">{ar.performance.subtitle}</p>
        </div>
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
          <Link
            to="/team/performance/weekly"
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50"
          >
            <ReportsIcon className="h-3.5 w-3.5" />
            {ar.performance.weekly.link}
          </Link>
          <Link
            to="/team/performance/report"
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50"
          >
            <ReportsIcon className="h-3.5 w-3.5" />
            {ar.performance.reportLink}
          </Link>
        </div>
      </div>

      {highlight && highlightSentence ? (
        <div className="crm-card rounded-xl border-t-3 border-t-blue-500 p-5">
          <p className="text-xs font-semibold text-slate-500">
            {fillTemplate(
              leader ? ar.performance.score.leaderLabel : ar.performance.bestActiveLabel,
              { month: monthLabel(monthKey) }
            )}
          </p>
          <div className="mt-3 flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-base font-bold text-white">
              {initialOf(highlight.name)}
            </span>
            <div className="min-w-0">
              <p className="truncate text-base font-bold text-slate-900">{highlight.name}</p>
              <p className="text-xs leading-relaxed text-slate-600">{highlightSentence}</p>
            </div>
          </div>
          {otherSentence ? (
            <p className="mt-3 border-t border-slate-100 pt-3 text-xs leading-relaxed text-slate-500">
              {otherSentence}
            </p>
          ) : null}
        </div>
      ) : (
        <div className="crm-card rounded-xl p-5">
          <p className="text-sm text-slate-600">
            {fillTemplate(ar.performance.bestEmpty, { month: monthLabel(monthKey) })}
          </p>
        </div>
      )}

      {idle.length > 0 ? (
        <div className="crm-card rounded-xl border-t-3 border-t-amber-500 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-bold text-slate-900">{ar.performance.idleTitle}</h2>
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 tabular-nums">
              {idle.length}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            {fillTemplate(ar.performance.idleHint, {
              days: countPhrase(IDLE_AFTER_DAYS, ar.performance.plural.days),
            })}
          </p>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {idle.map((member) => (
              <Link
                key={member.userId}
                to={`/team/performance/${member.userId}`}
                className="inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50/70 px-2.5 py-1 text-[11px] font-medium text-amber-800 transition-colors hover:bg-amber-100"
              >
                <span className="font-semibold">{member.name}</span>
                <span className="text-amber-600">{idleText(member)}</span>
              </Link>
            ))}
          </div>
        </div>
      ) : null}

      <div className="crm-card overflow-hidden rounded-xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-900">{ar.performance.rosterTitle}</h2>
            <p className="text-[11px] text-slate-500">
              {fillTemplate(ar.performance.rosterHint, {
                members: countPhrase(ranked.length, ar.performance.plural.members),
              })}
            </p>
          </div>
        </div>
        {ranked.length === 0 ? (
          <div className="p-4">
            <EmptyState message={ar.performance.rosterEmpty} />
          </div>
        ) : (
          ranked.map((member) => (
            <MemberRow
              key={member.userId}
              member={member}
              now={now}
              month={monthLabel(monthKey)}
              score={scores.get(member.userId)}
            />
          ))
        )}
      </div>

      <WeightsCard rows={rows} />

      <p className="text-[11px] leading-relaxed text-slate-400">
        {ar.performance.weights.rescale}
      </p>
    </section>
  );
}
