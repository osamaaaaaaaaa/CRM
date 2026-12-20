import { describe, expect, it } from 'vitest';
import { ar } from '../../i18n/ar';
import {
  lastActivityText,
  matrixToCsv,
  memberHistoryMatrix,
  reportFileName,
  reportMatrix,
} from './report';
import type { RankedMember } from './types';

const NOW = new Date('2026-12-19T14:00:00Z');

function ranked(overrides: Partial<RankedMember> = {}): RankedMember {
  return {
    userId: 'u1',
    name: 'منى',
    role: 'sales',
    leadsOwned: 12,
    leadsTouched: 4,
    followupsDue: 3,
    followupsOverdue: 1,
    dealsOpen: 5,
    dealsWon: 2,
    dealsLost: 1,
    wonMinor: 125_000_00,
    targetMinor: 100_000_00,
    lastActivityAt: '2026-12-18T10:00:00Z',
    achievedPct: 125,
    winRatePct: 66.7,
    idleDays: 1,
    isIdle: false,
    rank: 1,
    ...overrides,
  };
}

describe('reportMatrix', () => {
  it('prints the money in pounds and leaves a missing target blank', () => {
    const matrix = reportMatrix(
      [ranked(), ranked({ userId: 'u2', targetMinor: 0, achievedPct: null })],
      NOW
    );
    expect(matrix.headers).toHaveLength(14);
    expect(matrix.rows[0]?.[10]).toBe(100_000);
    expect(matrix.rows[0]?.[11]).toBe(125_000);
    expect(matrix.rows[0]?.[12]).toBe(125);
    expect(matrix.rows[1]?.[10]).toBe('');
    expect(matrix.rows[1]?.[12]).toBe('');
  });

  it('prints the role in his words, not the code', () => {
    const matrix = reportMatrix([ranked({ role: 'owner' })], NOW);
    expect(matrix.rows[0]?.[2]).toBe(ar.team.roles.owner);
  });

  it('reads the last movement as a person would say it', () => {
    expect(lastActivityText(ranked({ lastActivityAt: '2026-12-19T08:00:00Z' }), NOW)).toBe(
      ar.performance.lastToday
    );
    expect(lastActivityText(ranked({ lastActivityAt: null }), NOW)).toBe(ar.performance.lastNever);
  });
});

describe('matrixToCsv', () => {
  it('starts with a BOM, ends lines with CRLF and quotes what needs it', () => {
    const csv = matrixToCsv(reportMatrix([ranked({ name: 'منى، "أ" ' })], NOW));
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('\r\n');
    expect(csv).toContain('"منى، ""أ"" "');
  });
});

describe('memberHistoryMatrix', () => {
  it('has one row per month with the share, and a blank where there is no target', () => {
    const matrix = memberHistoryMatrix([
      {
        month: '2026-12',
        leadsTouched: 6,
        dealsWon: 2,
        wonMinor: 50_000_00,
        targetMinor: 100_000_00,
        achievedPct: 50,
      },
      {
        month: '2026-11',
        leadsTouched: 2,
        dealsWon: 0,
        wonMinor: 0,
        targetMinor: 0,
        achievedPct: null,
      },
    ]);
    expect(matrix.rows).toHaveLength(2);
    expect(matrix.rows[0]?.[4]).toBe(100_000);
    expect(matrix.rows[0]?.[5]).toBe(50);
    expect(matrix.rows[1]?.[4]).toBe('');
    expect(matrix.rows[1]?.[5]).toBe('');
  });
});

describe('reportFileName', () => {
  it('names the month, or the range when it is longer than a month', () => {
    expect(reportFileName('2026-12-01', '2026-12-31', 'csv')).toBe(
      `${ar.performance.report.fileBase}-2026-12-01_2026-12-31.csv`
    );
  });
});
