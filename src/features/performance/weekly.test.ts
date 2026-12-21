import { describe, expect, it } from 'vitest';
import { scoreTeam } from './score';
import type { StalledDeal, TeamMemberPerformance } from './types';
import {
  assertGrounded,
  buildWeeklyFacts,
  numericTokens,
  shiftWeekKey,
  weekBounds,
  weekStartKey,
  weeklyReport,
  weeklyReportText,
} from './weekly';

/**
 * The promise the report makes to the manager is that every number in it was counted first.
 * `assertGrounded` is how that is enforced, and every test here that renders prose runs it: a
 * figure typed into a sentence instead of a blank would fail before the text reached anyone.
 */

function member(
  overrides: Partial<TeamMemberPerformance> & { userId: string }
): TeamMemberPerformance {
  return {
    name: overrides.userId,
    role: 'sales',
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
    achievedPct: null,
    winRatePct: null,
    idleDays: null,
    isIdle: false,
    ...overrides,
  };
}

const week = {
  fromKey: '2026-12-13',
  toKey: '2026-12-19',
  periodLabel: 'من ١٣ ديسمبر إلى ١٩ ديسمبر',
};

function factsFor(rows: TeamMemberPerformance[], stalled: StalledDeal[] | undefined) {
  const scores = scoreTeam(rows);
  return buildWeeklyFacts({ rows, scores, stalled, ...week });
}

const richRows = [
  member({
    userId: 'u1',
    name: 'سارة',
    dealsWon: 2,
    wonMinor: 300_000_00,
    dealsOpen: 3,
    leadsCreated: 10,
    leadsConverted: 3,
    leadsStale: 4,
    followupsSettled: 8,
    followupsOnTime: 6,
    followupsOverdue: 2,
    firstResponseMinutes: 45,
  }),
  member({
    userId: 'u2',
    name: 'محمود',
    dealsWon: 1,
    wonMinor: 100_000_00,
    dealsOpen: 1,
    leadsCreated: 6,
    leadsConverted: 1,
    followupsSettled: 5,
    followupsOnTime: 2,
    firstResponseMinutes: 180,
  }),
];

const richStalled: StalledDeal[] = [
  {
    dealId: 'd1',
    title: 'شقة الزمالك',
    ownerId: 'u1',
    amountMinor: 250_000_00,
    daysStalled: 30,
  },
];

describe('the weekly report', () => {
  it('prints only figures the data holds', () => {
    const facts = factsFor(richRows, richStalled);
    const report = weeklyReport(facts);
    const text = weeklyReportText(report);
    expect(() => assertGrounded(text, facts)).not.toThrow();
    expect(numericTokens(text).length).toBeGreaterThan(0);
    // A placeholder that never got filled is a bug the screen has shown before.
    expect(text).not.toMatch(/\{\w+\}/);
  });

  it('catches a figure that was not counted, instead of passing it to the manager', () => {
    const facts = factsFor(richRows, richStalled);
    const text = weeklyReportText(weeklyReport(facts));
    expect(() => assertGrounded(`${text}\nواتقفل ٩٩٩ صفقة كمان.`, facts)).toThrow(/999/);
  });

  it('says what closed, who was best, and why in one line', () => {
    const facts = factsFor(richRows, richStalled);
    const report = weeklyReport(facts);
    const closed = report.sections.find((section) => section.key === 'closed');
    const best = report.sections.find((section) => section.key === 'best');
    expect(closed?.lines[0]).toContain('400,000.00');
    expect(closed?.lines[1]).toContain('300,000.00');
    expect(closed?.lines[1]).toContain('سارة');
    expect(best?.lines[0]).toContain('سارة');
    expect(best?.lines[0]).toContain('100');
    expect(best?.lines[0]).toContain('صفقات مقفولة');
    expect(best?.lines[1]).toContain('300,000.00');
  });

  it('names the members with leads sitting and the deals that have stalled, with their age', () => {
    const report = weeklyReport(factsFor(richRows, richStalled));
    const followup = report.sections.find((section) => section.key === 'followup');
    const stalled = report.sections.find((section) => section.key === 'stalled');
    expect(followup?.lines.join(' ')).toContain('سارة');
    expect(followup?.lines.join(' ')).toContain('4');
    expect(stalled?.lines.join(' ')).toContain('شقة الزمالك');
    expect(stalled?.lines.join(' ')).toContain('30');
  });

  it('does not claim a quiet week closed nothing when there is nothing to claim', () => {
    const quiet = [member({ userId: 'u1', name: 'سارة', leadsCreated: 3, leadsStale: 2 })];
    const facts = factsFor(quiet, []);
    const report = weeklyReport(facts);
    const closed = report.sections.find((section) => section.key === 'closed');
    expect(closed?.lines[0]).toBe('مفيش صفقة اتقفلت في الأسبوع ده.');
    expect(closed?.lines.join(' ')).not.toContain('ج.م.');
    expect(() => assertGrounded(weeklyReportText(report), facts)).not.toThrow();
  });

  it('says the stalled list is missing rather than saying nothing is stalled', () => {
    const report = weeklyReport(factsFor(richRows, undefined));
    const stalled = report.sections.find((section) => section.key === 'stalled');
    expect(stalled?.lines.join(' ')).toContain('مش متاحة');
  });

  it('tells the manager which of the five metrics the data cannot support', () => {
    const noLeads = [member({ userId: 'u1', name: 'سارة', dealsWon: 1, wonMinor: 100_000_00 })];
    const facts = factsFor(noLeads, []);
    const missing = weeklyReport(facts).sections.find((section) => section.key === 'missing');
    expect(missing?.lines.join(' ')).toContain('تحويل الليدز');
    expect(missing?.lines.join(' ')).toContain('سرعة الرد');
  });

  it('does not call a quiet week unsupported data', () => {
    // Nothing closed this week, but the data can still measure deal value: the metric drops
    // out for having no figures, it is not called unsupported.
    const quiet = [
      member({
        userId: 'u1',
        name: 'سارة',
        leadsCreated: 3,
        followupsSettled: 2,
        followupsOnTime: 1,
        firstResponseMinutes: 30,
      }),
    ];
    const facts = factsFor(quiet, []);
    expect(facts.missing).toEqual([]);
    expect(facts.dropped).toContain('متوسط قيمة الصفقة');
    const missing = weeklyReport(facts).sections.find((section) => section.key === 'missing');
    expect(missing?.lines.join(' ')).not.toContain('مش بتدعمها');
  });

  it('does not count new leads when the answering path cannot see them', () => {
    const noLeadCount = [member({ userId: 'u1', name: 'سارة', dealsWon: 1, wonMinor: 100_000_00 })];
    const facts = factsFor(noLeadCount, []);
    expect(facts.newLeads).toBeNull();
    const closed = weeklyReport(facts).sections.find((section) => section.key === 'closed');
    expect(closed?.lines.join(' ')).not.toContain('مجاش ليد');
  });
});

describe('weeks', () => {
  it('start on Sunday, the Egyptian working week', () => {
    // 20 December 2026 is a Sunday.
    expect(weekStartKey('2026-12-20')).toBe('2026-12-20');
    expect(weekStartKey('2026-12-23')).toBe('2026-12-20');
    expect(weekStartKey('2026-12-26')).toBe('2026-12-20');
    expect(weekBounds('2026-12-23')).toEqual({ fromKey: '2026-12-20', toKey: '2026-12-26' });
  });

  it('step a week at a time across a month boundary', () => {
    expect(shiftWeekKey('2026-12-27', 1)).toBe('2027-01-03');
    expect(shiftWeekKey('2027-01-03', -1)).toBe('2026-12-27');
  });
});
