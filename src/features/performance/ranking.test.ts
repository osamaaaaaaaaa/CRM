import { describe, expect, it } from 'vitest';
import {
  achievedPct,
  activityLeader,
  bestPerformer,
  historyFor,
  idleDaysOf,
  idleMembers,
  lastActivityOf,
  otherMetricLeader,
  rankTeam,
  toTeamRows,
  winRatePct,
} from './ranking';
import type { MemberMetrics, TeamMemberPerformance, TeamPerformancePayload } from './types';

const NOW = new Date('2026-12-19T14:00:00Z');

function metrics(overrides: Partial<MemberMetrics> & { userId: string }): MemberMetrics {
  return {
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
    ...overrides,
  };
}

function row(
  overrides: Partial<TeamMemberPerformance> & { userId: string }
): TeamMemberPerformance {
  const raw = metrics(overrides);
  return {
    ...raw,
    name: overrides.name ?? overrides.userId,
    role: overrides.role ?? 'sales',
    achievedPct: achievedPct(raw.wonMinor, raw.targetMinor),
    winRatePct: winRatePct(raw.dealsWon, raw.dealsLost),
    idleDays: idleDaysOf(raw.lastActivityAt, NOW),
    isIdle: false,
    ...overrides,
  };
}

describe('achievedPct', () => {
  it('is the share of the target, to one decimal', () => {
    expect(achievedPct(118_000_00, 100_000_00)).toBe(118);
    expect(achievedPct(25_000_00, 40_000_00)).toBe(62.5);
  });

  it('is null without a target, never 0%', () => {
    expect(achievedPct(50_000_00, 0)).toBeNull();
    expect(achievedPct(0, 0)).toBeNull();
  });
});

describe('winRatePct', () => {
  it('counts won out of everything that closed', () => {
    expect(winRatePct(3, 1)).toBe(75);
    expect(winRatePct(0, 4)).toBe(0);
  });

  it('is null when nothing closed', () => {
    expect(winRatePct(0, 0)).toBeNull();
  });
});

describe('idleDaysOf', () => {
  it('counts whole days since the last movement', () => {
    expect(idleDaysOf('2026-12-19T09:00:00Z', NOW)).toBe(0);
    expect(idleDaysOf('2026-12-12T14:00:00Z', NOW)).toBe(7);
  });

  it('is null when there is nothing recorded', () => {
    expect(idleDaysOf(null, NOW)).toBeNull();
    expect(idleDaysOf('not a date', NOW)).toBeNull();
  });
});

describe('lastActivityOf', () => {
  it('names today, yesterday, a few days, then a date', () => {
    expect(lastActivityOf(null, NOW)).toEqual({ kind: 'none' });
    expect(lastActivityOf('2026-12-19T08:00:00Z', NOW)).toEqual({ kind: 'today' });
    expect(lastActivityOf('2026-12-18T08:00:00Z', NOW)).toEqual({ kind: 'yesterday' });
    expect(lastActivityOf('2026-12-16T08:00:00Z', NOW)).toEqual({ kind: 'days', days: 3 });
    expect(lastActivityOf('2026-12-01T08:00:00Z', NOW)).toEqual({
      kind: 'date',
      date: '2026-12-01T08:00:00Z',
    });
  });
});

describe('rankTeam', () => {
  const rows = [
    row({ userId: 'a', name: 'أحمد', targetMinor: 100_000_00, wonMinor: 60_000_00, dealsWon: 2 }),
    row({ userId: 'b', name: 'باسم', targetMinor: 100_000_00, wonMinor: 110_000_00, dealsWon: 5 }),
    row({ userId: 'c', name: 'كريم', targetMinor: 0, wonMinor: 30_000_00, dealsWon: 4 }),
  ];

  it('ranks by the share of the target by default, and a member without a target sits last', () => {
    const ranked = rankTeam(rows);
    expect(ranked.map((item) => item.userId)).toEqual(['b', 'a', 'c']);
    expect(ranked[0]?.rank).toBe(1);
    expect(ranked[2]?.rank).toBe(3);
  });

  it('ranks by deals won when the metric says so', () => {
    const ranked = rankTeam(rows, 'deals_won');
    expect(ranked.map((item) => item.userId)).toEqual(['b', 'c', 'a']);
  });

  it('breaks a tie on the other metric, then on the money, then on the name', () => {
    const tied = [
      row({ userId: 'x', name: 'سامي', targetMinor: 100, wonMinor: 50, dealsWon: 1 }),
      row({ userId: 'y', name: 'رامي', targetMinor: 100, wonMinor: 50, dealsWon: 3 }),
    ];
    expect(rankTeam(tied)[0]?.userId).toBe('y');
  });
});

describe('bestPerformer', () => {
  it('is null when nobody has a figure worth calling best', () => {
    expect(bestPerformer([row({ userId: 'a' })])).toBeNull();
  });

  it('picks the leader on the chosen metric', () => {
    const best = bestPerformer([
      row({ userId: 'a', targetMinor: 100, wonMinor: 40, dealsWon: 1 }),
      row({ userId: 'b', targetMinor: 100, wonMinor: 80, dealsWon: 2 }),
    ]);
    expect(best?.userId).toBe('b');
  });
});

describe('otherMetricLeader', () => {
  it('names the leader on the metric that is not ranking', () => {
    const rows = [
      row({ userId: 'a', targetMinor: 100, wonMinor: 90, dealsWon: 1 }),
      row({ userId: 'b', targetMinor: 100, wonMinor: 40, dealsWon: 4 }),
    ];
    expect(bestPerformer(rows)?.userId).toBe('a');
    expect(otherMetricLeader(rows)?.userId).toBe('b');
  });
});

describe('idleMembers', () => {
  it('includes a member who never moved and one past the threshold', () => {
    const idle = idleMembers([
      row({ userId: 'never' }),
      row({ userId: 'old', lastActivityAt: '2026-12-01T08:00:00Z' }),
      row({ userId: 'fresh', lastActivityAt: '2026-12-19T08:00:00Z' }),
    ]);
    expect(idle.map((item) => item.userId)).toEqual(['never', 'old']);
  });
});

describe('toTeamRows', () => {
  const payload: TeamPerformancePayload = {
    from: '2026-12-01',
    to: '2026-12-31',
    members: [
      metrics({ userId: 'a', leadsOwned: 12, wonMinor: 50_000_00, targetMinor: 100_000_00 }),
      metrics({ userId: 'ghost', leadsOwned: 3 }),
    ],
    history: [
      {
        userId: 'a',
        month: '2026-11',
        leadsTouched: 4,
        dealsWon: 1,
        wonMinor: 20_000_00,
        targetMinor: 100_000_00,
      },
      {
        userId: 'a',
        month: '2026-12',
        leadsTouched: 6,
        dealsWon: 2,
        wonMinor: 50_000_00,
        targetMinor: 100_000_00,
      },
    ],
  };

  const team = [
    {
      user_id: 'a',
      display_name: 'منى',
      email: 'mona@example.test',
      role: 'sales' as const,
      status: 'active',
      id: 'm1',
      tenant_id: 't',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
      invited_by: null,
      full_name: null,
    },
  ];

  it('names every active member, with zeros when the database has nothing on them', () => {
    const rows = toTeamRows(payload, team, NOW, 'بدون اسم');
    expect(rows.map((item) => item.userId).sort()).toEqual(['a', 'ghost']);
    expect(rows.find((item) => item.userId === 'a')?.name).toBe('منى');
    expect(rows.find((item) => item.userId === 'a')?.achievedPct).toBe(50);
    expect(rows.find((item) => item.userId === 'ghost')?.name).toBe('بدون اسم');
  });

  it('still shows a member the roster does not name', () => {
    const rows = toTeamRows(payload, [], NOW, 'بدون اسم');
    expect(rows).toHaveLength(2);
  });

  it('returns history newest first with the share worked out', () => {
    const history = historyFor(payload, 'a');
    expect(history.map((point) => point.month)).toEqual(['2026-12', '2026-11']);
    expect(history[0]?.achievedPct).toBe(50);
  });
});

describe('activityLeader', () => {
  const base = {
    userId: 'u',
    name: 'x',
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
    achievedPct: null,
    winRatePct: null,
    idleDays: 1,
    isIdle: false,
    lastActivityAt: null as string | null,
  };

  it('names a most active member when there is no target and no closed deal', () => {
    const leader = activityLeader([
      { ...base, userId: 'a', name: 'أ', lastActivityAt: '2026-12-17T10:00:00Z' },
      {
        ...base,
        userId: 'b',
        name: 'ب',
        leadsTouched: 2,
        dealsOpen: 1,
        lastActivityAt: '2026-12-18T10:00:00Z',
      },
    ]);
    expect(leader?.userId).toBe('b');
  });

  it('says nobody only when the team recorded nothing at all', () => {
    expect(
      activityLeader([
        { ...base, userId: 'a', name: 'أ', lastActivityAt: null, idleDays: null },
        { ...base, userId: 'b', name: 'ب', lastActivityAt: null, idleDays: null },
      ])
    ).toBeNull();
  });
});

describe('toTeamRows names', () => {
  it('never prints a generated handle as a name', () => {
    const rows = toTeamRows(
      { from: '2026-12-01', to: '2026-12-31', members: [], history: [] },
      [
        {
          user_id: 'u1',
          display_name: null,
          full_name: null,
          email: 'qa.invite.1797515607545@example.com',
          role: 'sales',
          status: 'active',
        } as never,
      ],
      new Date('2026-12-19T10:00:00Z'),
      'عضو من غير اسم'
    );
    expect(rows[0]?.name).toBe('عضو من غير اسم');
  });
});
