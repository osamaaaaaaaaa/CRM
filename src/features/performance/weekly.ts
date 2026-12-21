/**
 * تقرير الأسبوع: the manager's weekly read, in sentences.
 *
 * There is no language model anywhere in this file. Every sentence is a template from
 * `i18n/t.ts`, and every blank in it is filled from `WeeklyFacts`, which is counted from the
 * same payload the screen shows. The renderer does no arithmetic of its own: a number it prints
 * is a field of the facts, so a figure that is not in the data has nowhere to come from.
 *
 * `assertGrounded` is the guard, and `weekly.test.ts` runs it on real fixtures: every digit in
 * the finished report must appear in the facts it was rendered from. A hand-written number in a
 * template fails the test instead of reaching the manager.
 */
import { t } from '../../i18n';
import { fillTemplate } from '../../lib/template';
import { countPhrase } from '../../lib/plural';
import { formatMoneyEGP } from '../../lib/format';
import { metricValue, publishedWeights, topMoverLabel, type Score, type ScoreKey } from './score';
import { STALL_AFTER_DAYS, type StalledDeal, type TeamMemberPerformance } from './types';

export interface WeeklyLeadGap {
  name: string;
  leadsStale: number;
  overdue: number;
}

export interface WeeklyStalledDeal {
  title: string;
  name: string;
  days: number;
  value: string;
}

/** Every number the report can print, already counted and formatted. */
export interface WeeklyFacts {
  fromKey: string;
  toKey: string;
  periodLabel: string;
  scale: number;
  memberCount: number;
  dealsWon: number;
  wonValue: string;
  /** Null when the data cannot count new leads at all; not zero, which would be a claim. */
  newLeads: number | null;
  topCloser: { name: string; dealsWon: number; wonValue: string } | null;
  best: { name: string; score: number; dealsWon: number; wonValue: string; metric: string } | null;
  stalledAvailable: boolean;
  stalledShown: WeeklyStalledDeal[];
  stalledCount: number;
  stalledMore: number;
  stallDays: number;
  gapMembers: number;
  gapLeads: number;
  gapLate: number;
  gapShown: WeeklyLeadGap[];
  missing: string[];
  dropped: string[];
}

export interface WeeklyInput {
  rows: ReadonlyArray<TeamMemberPerformance>;
  scores: ReadonlyMap<string, Score>;
  /** The payload's stalled deals, or undefined when the path that answered cannot see them. */
  stalled: StalledDeal[] | undefined;
  fromKey: string;
  toKey: string;
  periodLabel: string;
}

const SHOWN_GAPS = 3;
const SHOWN_STALLED = 3;

function nameOf(rows: ReadonlyArray<TeamMemberPerformance>, userId: string): string {
  return rows.find((row) => row.userId === userId)?.name ?? t.performance.unnamed;
}

/** Count the week. Nothing here decides how a sentence reads; that is `weeklyReport`. */
export function buildWeeklyFacts(input: WeeklyInput): WeeklyFacts {
  const rows = input.rows;
  const dealsWon = rows.reduce((sum, row) => sum + row.dealsWon, 0);
  const wonMinor = rows.reduce((sum, row) => sum + row.wonMinor, 0);

  const countsLeads = rows.some((row) => row.leadsCreated !== undefined);
  const newLeads = countsLeads ? rows.reduce((sum, row) => sum + (row.leadsCreated ?? 0), 0) : null;

  const closers = rows.filter((row) => row.dealsWon > 0);
  const topCloserRow = closers.reduce<TeamMemberPerformance | null>(
    (best, row) => (best === null || row.wonMinor > best.wonMinor ? row : best),
    null
  );

  let bestRow: TeamMemberPerformance | null = null;
  let bestScore: Score | undefined;
  for (const row of rows) {
    const score = input.scores.get(row.userId);
    if (!score || score.total <= 0) continue;
    if (!bestScore || score.total > bestScore.total) {
      bestRow = row;
      bestScore = score;
    }
  }

  const gaps = rows
    .map((row) => ({
      name: row.name,
      leadsStale: row.leadsStale ?? 0,
      overdue: row.followupsOverdue,
    }))
    .filter((gap) => gap.leadsStale > 0 || gap.overdue > 0)
    .sort((a, b) => b.leadsStale + b.overdue - (a.leadsStale + a.overdue));

  const stalledAll = (input.stalled ?? [])
    .map((deal) => ({
      title: deal.title,
      name: nameOf(rows, deal.ownerId),
      days: deal.daysStalled,
      value: formatMoneyEGP(deal.amountMinor),
    }))
    .sort((a, b) => b.days - a.days);

  const published = publishedWeights(rows);
  const missing: string[] = [];
  const dropped: string[] = [];
  for (const weight of published) {
    if (!weight.available) missing.push(weight.label);
    else if (rows.every((row) => metricValue(row, weight.key as ScoreKey) === null)) {
      dropped.push(weight.label);
    }
  }

  return {
    fromKey: input.fromKey,
    toKey: input.toKey,
    periodLabel: input.periodLabel,
    scale: 100,
    memberCount: rows.length,
    dealsWon,
    wonValue: formatMoneyEGP(wonMinor),
    newLeads,
    topCloser:
      topCloserRow === null
        ? null
        : {
            name: topCloserRow.name,
            dealsWon: topCloserRow.dealsWon,
            wonValue: formatMoneyEGP(topCloserRow.wonMinor),
          },
    best:
      bestRow === null || bestScore === undefined
        ? null
        : {
            name: bestRow.name,
            score: bestScore.total,
            dealsWon: bestRow.dealsWon,
            wonValue: formatMoneyEGP(bestRow.wonMinor),
            metric: topMoverLabel(bestScore) ?? t.performance.score.notEnough,
          },
    stalledAvailable: input.stalled !== undefined,
    stalledShown: stalledAll.slice(0, SHOWN_STALLED),
    stalledCount: stalledAll.length,
    stalledMore: Math.max(0, stalledAll.length - SHOWN_STALLED),
    stallDays: STALL_AFTER_DAYS,
    gapMembers: gaps.length,
    gapLeads: rows.reduce((sum, row) => sum + (row.leadsStale ?? 0), 0),
    gapLate: rows.reduce((sum, row) => sum + row.followupsOverdue, 0),
    gapShown: gaps.slice(0, SHOWN_GAPS),
    missing,
    dropped,
  };
}

export type WeeklySectionKey = 'closed' | 'best' | 'followup' | 'stalled' | 'missing';

export interface WeeklyReportSection {
  key: WeeklySectionKey;
  title: string;
  lines: string[];
}

export interface WeeklyReport {
  title: string;
  period: string;
  sections: WeeklyReportSection[];
}

/**
 * The week, in sentences. Every blank below is a field of `facts`; nothing is computed here,
 * so this function cannot produce a figure the data does not hold.
 */
export function weeklyReport(facts: WeeklyFacts): WeeklyReport {
  const weekly = t.performance.weekly;
  const sections: WeeklyReportSection[] = [];

  const closedLines: string[] = [];
  if (facts.dealsWon === 0) {
    closedLines.push(weekly.closedNone);
  } else {
    closedLines.push(
      fillTemplate(weekly.closedSome, {
        deals: countPhrase(facts.dealsWon, t.performance.plural.deals),
        value: facts.wonValue,
      })
    );
    if (facts.topCloser) {
      closedLines.push(
        fillTemplate(weekly.closedLead, {
          name: facts.topCloser.name,
          value: facts.topCloser.wonValue,
          deals: countPhrase(facts.topCloser.dealsWon, t.performance.plural.deals),
        })
      );
    }
  }
  if (facts.newLeads === null) {
    // Nothing to say: the path that answered does not count new leads.
  } else if (facts.newLeads === 0) {
    closedLines.push(weekly.newLeadsNone);
  } else {
    closedLines.push(
      fillTemplate(weekly.newLeadsSome, {
        leads: countPhrase(facts.newLeads, t.performance.plural.leads),
      })
    );
  }
  sections.push({ key: 'closed', title: weekly.sections.closed, lines: closedLines });

  const bestLines: string[] = [];
  if (facts.best === null) {
    bestLines.push(weekly.bestNone);
  } else {
    bestLines.push(
      fillTemplate(weekly.bestLine, {
        name: facts.best.name,
        score: facts.best.score,
        scale: facts.scale,
        metric: facts.best.metric,
      })
    );
    bestLines.push(
      fillTemplate(weekly.bestWhy, {
        deals: countPhrase(facts.best.dealsWon, t.performance.plural.deals),
        value: facts.best.wonValue,
        metric: facts.best.metric,
      })
    );
  }
  sections.push({ key: 'best', title: weekly.sections.best, lines: bestLines });

  const followupLines: string[] = [];
  if (facts.gapMembers === 0) {
    followupLines.push(weekly.followupNone);
  } else {
    if (facts.gapLeads > 0 && facts.gapLate > 0) {
      followupLines.push(
        fillTemplate(weekly.followupIntro, {
          leads: countPhrase(facts.gapLeads, t.performance.plural.leads),
          members: countPhrase(facts.gapMembers, t.performance.plural.members),
          late: countPhrase(facts.gapLate, t.performance.plural.followups),
        })
      );
    }
    for (const gap of facts.gapShown) {
      if (gap.leadsStale > 0 && gap.overdue > 0) {
        followupLines.push(
          fillTemplate(weekly.followupMember, {
            name: gap.name,
            leads: countPhrase(gap.leadsStale, t.performance.plural.leads),
            late: countPhrase(gap.overdue, t.performance.plural.followups),
          })
        );
      } else if (gap.leadsStale > 0) {
        followupLines.push(
          fillTemplate(weekly.followupMemberLeads, {
            name: gap.name,
            leads: countPhrase(gap.leadsStale, t.performance.plural.leads),
          })
        );
      } else {
        followupLines.push(
          fillTemplate(weekly.followupMemberLate, {
            name: gap.name,
            late: countPhrase(gap.overdue, t.performance.plural.followups),
          })
        );
      }
    }
  }
  sections.push({ key: 'followup', title: weekly.sections.followup, lines: followupLines });

  if (facts.stalledAvailable) {
    const stalledLines: string[] = [];
    if (facts.stalledCount === 0) {
      stalledLines.push(weekly.stalledNone);
    } else {
      stalledLines.push(
        fillTemplate(weekly.stalledIntro, {
          deals: countPhrase(facts.stalledCount, t.performance.plural.deals),
          days: countPhrase(facts.stallDays, t.performance.plural.days),
        })
      );
      for (const deal of facts.stalledShown) {
        stalledLines.push(
          fillTemplate(weekly.stalledLine, {
            title: deal.title,
            name: deal.name,
            days: countPhrase(deal.days, t.performance.plural.days),
            value: deal.value,
          })
        );
      }
      if (facts.stalledMore > 0) {
        stalledLines.push(
          fillTemplate(weekly.stalledMore, {
            count: countPhrase(facts.stalledMore, t.performance.plural.deals),
          })
        );
      }
    }
    sections.push({ key: 'stalled', title: weekly.sections.stalled, lines: stalledLines });
  } else {
    sections.push({
      key: 'stalled',
      title: weekly.sections.stalled,
      lines: [weekly.stalledUnavailable],
    });
  }

  const missingLines: string[] = [];
  if (facts.missing.length === 0 && facts.dropped.length === 0) {
    missingLines.push(weekly.missingNone);
  }
  if (facts.missing.length > 0) {
    missingLines.push(
      fillTemplate(t.performance.weights.structural, {
        metrics: facts.missing.join(t.common.listSeparator),
      })
    );
  }
  if (facts.dropped.length > 0) {
    missingLines.push(
      fillTemplate(t.performance.weights.dropped, {
        metrics: facts.dropped.join(t.common.listSeparator),
      })
    );
  }
  sections.push({ key: 'missing', title: weekly.sections.missing, lines: missingLines });

  return {
    title: weekly.title,
    period: facts.periodLabel,
    sections,
  };
}

/** The whole report as one block of text, for the copy button and the downloaded file. */
export function weeklyReportText(report: WeeklyReport): string {
  const lines: string[] = [report.title, report.period, ''];
  for (const section of report.sections) {
    lines.push(section.title);
    for (const line of section.lines) lines.push(line);
    lines.push('');
  }
  return lines.join('\n').trim();
}

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

/** Western digits, so a token from either digit system compares equal. */
function normalizeDigits(text: string): string {
  return text.replace(/[٠-٩۰-۹]/g, (digit) => {
    const arabic = ARABIC_DIGITS.indexOf(digit);
    if (arabic >= 0) return String(arabic);
    return String(PERSIAN_DIGITS.indexOf(digit));
  });
}

/** Every number-shaped token in a string. */
export function numericTokens(text: string): string[] {
  return normalizeDigits(text).match(/\d+(?:[.,]\d+)*/g) ?? [];
}

/**
 * Throws when the report prints a number the facts do not hold.
 *
 * This is the enforcement behind the promise in the report: the prose is assembled, not
 * written, so any figure in it has to be a figure that was counted first.
 */
export function assertGrounded(text: string, facts: WeeklyFacts): void {
  const allowed = new Set(numericTokens(JSON.stringify(facts)));
  const stray = numericTokens(text).filter((token) => !allowed.has(token));
  if (stray.length > 0) {
    throw new Error(`weekly report printed figures the data does not hold: ${stray.join(', ')}`);
  }
}

/**
 * Weeks start on Sunday in Cairo, the Egyptian working week, and run seven days.
 *
 * The keys are plain `yyyy-mm-dd` day keys, the same ones the month screen uses, so the week
 * and the month read their numbers from the same Cairo day boundary.
 */
export function weekStartKey(dayKey: string): string {
  const [year, month, day] = dayKey.split('-').map(Number);
  const date = new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1));
  date.setUTCDate(date.getUTCDate() - date.getUTCDay());
  return date.toISOString().slice(0, 10);
}

export function shiftWeekKey(key: string, weeks: number): string {
  const [year, month, day] = key.split('-').map(Number);
  const date = new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, (day ?? 1) + weeks * 7));
  return date.toISOString().slice(0, 10);
}

export function weekBounds(key: string): { fromKey: string; toKey: string } {
  const fromKey = weekStartKey(key);
  const [year, month, day] = fromKey.split('-').map(Number);
  const toKey = new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, (day ?? 1) + 6))
    .toISOString()
    .slice(0, 10);
  return { fromKey, toKey };
}
