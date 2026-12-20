/**
 * Ranking and the figures around it, kept out of the screens so they can be tested alone.
 *
 * Two metrics are implemented because the owner has not said whether «الأفضل» means the share
 * of the target or the number of deals. `RANKING_METRIC` in `types.ts` picks one; the other is
 * printed beside it wherever the ranking is shown.
 */
import type { TeamMember } from '../team/types';
import {
  IDLE_AFTER_DAYS,
  RANKING_METRIC,
  type MemberMetrics,
  type RankedMember,
  type RankingMetric,
  type TeamMemberPerformance,
  type TeamPerformancePayload,
} from './types';

const DAY_MS = 86_400_000;

/**
 * What the roster prints for a member.
 *
 * A generated handle like `qa.invite.1797515607545` is not a name a person writes, so a member
 * with no name of their own reads as «عضو من غير اسم» rather than as their address.
 */
function readableName(member: TeamMember, unnamed: string): string {
  const display = (member.display_name ?? '').trim();
  if (display) return display;
  const full = (member.full_name ?? '').trim();
  if (full) return full;
  return unnamed;
}

/** Share of the month's target a member reached, to one decimal. `null` without a target. */
export function achievedPct(wonMinor: number, targetMinor: number): number | null {
  if (!Number.isFinite(targetMinor) || targetMinor <= 0) return null;
  return Math.round((wonMinor / targetMinor) * 1000) / 10;
}

/** Won out of every deal that closed. `null` when nothing closed, never `0%`. */
export function winRatePct(won: number, lost: number): number | null {
  const closed = won + lost;
  if (closed <= 0) return null;
  return Math.round((won / closed) * 1000) / 10;
}

/** Whole days since the last recorded movement. `null` when there is nothing to measure from. */
export function idleDaysOf(lastActivityAt: string | null, now: Date): number | null {
  if (!lastActivityAt) return null;
  const then = new Date(lastActivityAt).getTime();
  if (Number.isNaN(then)) return null;
  return Math.max(0, Math.floor((now.getTime() - then) / DAY_MS));
}

/** What the last-activity column says, as data the screens turn into his words. */
export type LastActivity =
  | { kind: 'none' }
  | { kind: 'today' }
  | { kind: 'yesterday' }
  | { kind: 'days'; days: number }
  | { kind: 'date'; date: string };

export function lastActivityOf(lastActivityAt: string | null, now: Date): LastActivity {
  if (!lastActivityAt) return { kind: 'none' };
  const then = new Date(lastActivityAt);
  if (Number.isNaN(then.getTime())) return { kind: 'none' };
  const days = Math.max(0, Math.floor((now.getTime() - then.getTime()) / DAY_MS));
  if (days === 0) return { kind: 'today' };
  if (days === 1) return { kind: 'yesterday' };
  if (days < IDLE_AFTER_DAYS) return { kind: 'days', days };
  return { kind: 'date', date: lastActivityAt };
}

/** The number a metric ranks by. */
export function scoreOf(
  row: Pick<TeamMemberPerformance, 'achievedPct' | 'dealsWon'>,
  metric: RankingMetric
): number | null {
  return metric === 'target_share' ? row.achievedPct : row.dealsWon;
}

function otherScore(row: TeamMemberPerformance, metric: RankingMetric): number | null {
  return scoreOf(row, metric === 'target_share' ? 'deals_won' : 'target_share');
}

/**
 * The team, best first.
 *
 * A member with no target cannot be ranked on a share they do not have, so they sit below
 * everyone who does and are ordered among themselves by the other metric. Ties fall to the
 * other metric, then to the money won, then to the name, so the order never depends on the
 * order the database happened to return.
 */
export function rankTeam(
  rows: readonly TeamMemberPerformance[],
  metric: RankingMetric = RANKING_METRIC
): RankedMember[] {
  const sorted = [...rows].sort((a, b) => {
    const aScore = scoreOf(a, metric);
    const bScore = scoreOf(b, metric);
    if (aScore === null && bScore !== null) return 1;
    if (bScore === null && aScore !== null) return -1;
    if (aScore !== null && bScore !== null && aScore !== bScore) return bScore - aScore;

    const aOther = otherScore(a, metric);
    const bOther = otherScore(b, metric);
    if (aOther === null && bOther !== null) return 1;
    if (bOther === null && aOther !== null) return -1;
    if (aOther !== null && bOther !== null && aOther !== bOther) return bOther - aOther;

    if (a.wonMinor !== b.wonMinor) return b.wonMinor - a.wonMinor;
    return a.name.localeCompare(b.name, 'ar');
  });

  return sorted.map((row, index) => ({ ...row, rank: index + 1 }));
}

/** How much a member actually moved this month: the three counts a person would name. */
export function activityScore(row: TeamMemberPerformance): number {
  return row.leadsTouched + row.followupsDue + row.dealsWon;
}

/**
 * The member who did the most this month, when nobody has a target or a closed deal to be
 * best at. A team with work in it always has a most active person; only a team with no work
 * at all has no answer, and that is the one case the screen is allowed to say so.
 */
export function activityLeader(
  rows: readonly TeamMemberPerformance[]
): TeamMemberPerformance | null {
  const ranked = [...rows].sort((a, b) => {
    const score = activityScore(b) - activityScore(a);
    if (score !== 0) return score;
    const aLast = a.lastActivityAt ?? '';
    const bLast = b.lastActivityAt ?? '';
    if (aLast !== bLast) return bLast.localeCompare(aLast);
    return a.name.localeCompare(b.name, 'ar');
  });
  const first = ranked[0];
  if (!first) return null;
  return activityScore(first) > 0 ? first : null;
}

/** The best performer, or null when nobody has a figure worth calling best. */
export function bestPerformer(
  rows: readonly TeamMemberPerformance[],
  metric: RankingMetric = RANKING_METRIC
): TeamMemberPerformance | null {
  const ranked = rankTeam(rows, metric);
  const first = ranked[0];
  if (!first) return null;
  const score = scoreOf(first, metric);
  if (score === null || score <= 0) return null;
  return first;
}

/** The leader on the other metric, for the line that sits under the callout. */
export function otherMetricLeader(
  rows: readonly TeamMemberPerformance[],
  metric: RankingMetric = RANKING_METRIC
): TeamMemberPerformance | null {
  const other: RankingMetric = metric === 'target_share' ? 'deals_won' : 'target_share';
  const leader = rankTeam(rows, other)[0];
  if (!leader) return null;
  const score = scoreOf(leader, other);
  if (score === null || score <= 0) return null;
  return leader;
}

/** Everyone with no recorded movement for `days` days, or with no movement at all. */
export function idleMembers(
  rows: readonly TeamMemberPerformance[],
  days: number = IDLE_AFTER_DAYS
): TeamMemberPerformance[] {
  return rows.filter((row) => row.isIdle || row.idleDays === null || row.idleDays >= days);
}

/**
 * The payload joined with the team roster: every active member appears, with zeros when the
 * database has nothing on them yet, and a member the roster does not name still appears.
 */
export function toTeamRows(
  payload: TeamPerformancePayload | undefined,
  team: readonly TeamMember[] | undefined,
  now: Date,
  unnamed: string
): TeamMemberPerformance[] {
  const metrics = new Map((payload?.members ?? []).map((row) => [row.userId, row]));
  const roster = (team ?? []).filter((member) => member.status === 'active');
  const seen = new Set<string>();
  const rows: TeamMemberPerformance[] = [];

  function push(userId: string, name: string, role: string, raw: MemberMetrics) {
    const idleDays = idleDaysOf(raw.lastActivityAt, now);
    rows.push({
      ...raw,
      userId,
      name,
      role,
      achievedPct: achievedPct(raw.wonMinor, raw.targetMinor),
      winRatePct: winRatePct(raw.dealsWon, raw.dealsLost),
      idleDays,
      isIdle: idleDays === null || idleDays >= IDLE_AFTER_DAYS,
    });
  }

  const empty = (userId: string): MemberMetrics => ({
    userId,
    leadsOwned: 0,
    leadsTouched: 0,
    followupsDue: 0,
    followupsOverdue: 0,
    dealsOpen: 0,
    dealsWon: 0,
    dealsLost: 0,
    wonMinor: 0,
    targetMinor: 0,
    lastActivityAt: null,
  });

  for (const member of roster) {
    seen.add(member.user_id);
    push(
      member.user_id,
      readableName(member, unnamed),
      member.role,
      metrics.get(member.user_id) ?? empty(member.user_id)
    );
  }

  for (const raw of payload?.members ?? []) {
    if (seen.has(raw.userId)) continue;
    push(raw.userId, unnamed, '', raw);
  }

  return rows;
}

/** History for one member, newest month first. */
export function historyFor(
  payload: TeamPerformancePayload | undefined,
  userId: string
): Array<{
  month: string;
  leadsTouched: number;
  dealsWon: number;
  wonMinor: number;
  targetMinor: number;
  achievedPct: number | null;
}> {
  return (payload?.history ?? [])
    .filter((point) => point.userId === userId)
    .sort((a, b) => b.month.localeCompare(a.month))
    .map((point) => ({
      month: point.month,
      leadsTouched: point.leadsTouched,
      dealsWon: point.dealsWon,
      wonMinor: point.wonMinor,
      targetMinor: point.targetMinor,
      achievedPct: achievedPct(point.wonMinor, point.targetMinor),
    }));
}
