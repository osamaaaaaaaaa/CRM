import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { scoreTeam } from '../../features/performance/score';
import type { TeamMemberPerformance } from '../../features/performance/types';
import { ScoreCard, ScoreChip, WeightsCard } from './PerformanceScore';

/**
 * The score card is what a broker reads to see why they are where they are, so it has to print
 * the published weights, the member's own figures, and no unfilled placeholder.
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

const rows = [
  member({
    userId: 'u1',
    name: 'سارة',
    dealsWon: 2,
    wonMinor: 300_000_00,
    leadsCreated: 10,
    leadsConverted: 3,
    followupsSettled: 8,
    followupsOnTime: 6,
    firstResponseMinutes: 45,
  }),
  member({ userId: 'u2', name: 'محمود', dealsWon: 1, wonMinor: 100_000_00 }),
];

describe('the score card', () => {
  it('publishes all five weights, with what each one is worth', () => {
    const html = renderToStaticMarkup(<WeightsCard rows={rows} />);
    expect(html).not.toMatch(/\{\w+\}/);
    expect(html).toContain('صفقات مقفولة');
    expect(html).toContain('تحويل الليدز');
    expect(html).toContain('التزام المتابعة');
    expect(html).toContain('سرعة الرد');
    expect(html).toContain('متوسط قيمة الصفقة');
    expect(html).toContain('25٪');
    expect(html).toContain('15٪');
    expect(html).toContain('10٪');
  });

  it('marks a metric the current data cannot support instead of scoring it silently', () => {
    const html = renderToStaticMarkup(<WeightsCard rows={[member({ userId: 'solo' })]} />);
    expect(html).toContain('البيانات الحالية مش بتدعم المقياس ده');
  });

  it('shows the member their score, their rank and what moved it', () => {
    const scores = scoreTeam(rows);
    const score = scores.get('u1');
    const html = renderToStaticMarkup(<ScoreCard score={score} rank={1} count={2} />);
    expect(html).not.toMatch(/\{\w+\}/);
    expect(html).toContain('100');
    expect(html).toContain('ترتيبه 1 من 2');
    expect(html).toContain('دقيقة');
  });

  it('says so plainly when there is not enough to score', () => {
    const html = renderToStaticMarkup(<ScoreCard score={undefined} rank={1} count={1} />);
    expect(html).toContain('لسه مفيش أرقام كفاية.');
  });

  it('puts the score beside the name in the roster', () => {
    const html = renderToStaticMarkup(<ScoreChip score={scoreTeam(rows).get('u2')} />);
    expect(html).not.toMatch(/\{\w+\}/);
    expect(html).toContain('من ١٠٠');
  });
});
