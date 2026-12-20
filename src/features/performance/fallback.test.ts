import { describe, expect, it } from 'vitest';
import { buildPerformancePayload, cairoDayStart, type PerformanceInput } from './fallback';

/**
 * The fallback has to answer what `team_performance` answers. These fixtures are written from
 * the migration's own definitions, so a change on either side that makes them disagree fails
 * here instead of on a screen.
 */

const stages = [
  { id: 'open', is_won: false, is_lost: false },
  { id: 'won', is_won: true, is_lost: false },
  { id: 'lost', is_won: false, is_lost: true },
];

function input(overrides: Partial<PerformanceInput> = {}): PerformanceInput {
  return {
    memberIds: ['u1', 'u2'],
    stages,
    fromKey: '2026-12-01',
    toKey: '2026-12-31',
    todayKey: '2026-12-19',
    leads: [
      {
        id: 'l1',
        owner_id: 'u1',
        created_at: '2026-12-01T08:00:00Z',
        updated_at: '2026-12-05T10:00:00Z',
      },
      {
        id: 'l2',
        owner_id: 'u1',
        created_at: '2026-11-01T08:00:00Z',
        updated_at: '2026-11-20T10:00:00Z',
      },
    ],
    activities: [
      {
        assigned_to: 'u1',
        lead_id: null,
        due_at: '2026-12-10T09:00:00Z',
        completed_at: null,
        created_at: '2026-12-09T12:00:00Z',
      },
      {
        assigned_to: 'u1',
        lead_id: null,
        due_at: '2026-12-25T09:00:00Z',
        completed_at: null,
        created_at: '2026-12-09T12:00:00Z',
      },
      {
        assigned_to: 'u1',
        lead_id: null,
        due_at: '2026-12-02T09:00:00Z',
        completed_at: '2026-12-03T08:00:00Z',
        created_at: '2026-12-01T08:00:00Z',
      },
    ],
    deals: [
      {
        id: 'd1',
        title: 'شقة ١',
        owner_id: 'u1',
        lead_id: null,
        stage_id: 'won',
        amount_minor: 100_000_00,
        created_at: '2026-12-06T10:00:00Z',
        updated_at: '2026-12-06T10:00:00Z',
      },
      {
        id: 'd2',
        title: 'شقة ٢',
        owner_id: 'u1',
        lead_id: null,
        stage_id: 'open',
        amount_minor: 50_000_00,
        created_at: '2026-12-07T10:00:00Z',
        updated_at: '2026-12-11T12:00:00Z',
      },
      {
        id: 'd3',
        title: 'شقة ٣',
        owner_id: 'u1',
        lead_id: null,
        stage_id: 'lost',
        amount_minor: 70_000_00,
        created_at: '2026-12-08T10:00:00Z',
        updated_at: '2026-12-08T10:00:00Z',
      },
    ],
    targets: [{ user_id: 'u1', period_start: '2026-12-01', target_minor: 500_000_00 }],
    ...overrides,
  };
}

describe('buildPerformancePayload', () => {
  it('counts a month the way team_performance defines it', () => {
    const payload = buildPerformancePayload(input());
    const u1 = payload.members.find((member) => member.userId === 'u1');
    expect(u1).toEqual({
      userId: 'u1',
      leadsOwned: 2,
      leadsTouched: 1,
      followupsDue: 2,
      followupsOverdue: 1,
      dealsOpen: 1,
      dealsWon: 1,
      dealsLost: 1,
      wonMinor: 100_000_00,
      targetMinor: 500_000_00,
      lastActivityAt: '2026-12-11T12:00:00Z',
      leadsCreated: 1,
      leadsConverted: 0,
      leadsStale: 1,
      firstResponseMinutes: null,
      followupsOnTime: 0,
      followupsSettled: 3,
    });
  });

  it('keeps a member with nothing recorded at zero, not at null', () => {
    const payload = buildPerformancePayload(input());
    expect(payload.members.find((member) => member.userId === 'u2')).toEqual({
      userId: 'u2',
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
      leadsCreated: 0,
      leadsConverted: 0,
      leadsStale: 0,
      firstResponseMinutes: null,
      followupsOnTime: 0,
      followupsSettled: 0,
    });
  });

  it('counts a lead at the Cairo month boundary in the month it happened', () => {
    // 22:30 UTC on 31 December is 00:30 on 1 January in Cairo, so it is not December's work.
    const payload = buildPerformancePayload(
      input({
        leads: [
          {
            id: 'l1',
            owner_id: 'u1',
            created_at: '2026-12-01T08:00:00Z',
            updated_at: '2026-12-05T10:00:00Z',
          },
          {
            id: 'l2',
            owner_id: 'u1',
            created_at: '2026-11-01T08:00:00Z',
            updated_at: '2026-12-31T22:30:00Z',
          },
        ],
      })
    );
    const u1 = payload.members.find((member) => member.userId === 'u1');
    expect(u1?.leadsOwned).toBe(2);
    expect(u1?.leadsTouched).toBe(1);
  });

  it('walks six months of history ending at the selected month, per member', () => {
    const payload = buildPerformancePayload(input());
    const u1 = payload.history.filter((point) => point.userId === 'u1');
    expect(u1.map((point) => point.month)).toEqual([
      '2026-07',
      '2026-08',
      '2026-09',
      '2026-10',
      '2026-11',
      '2026-12',
    ]);
    expect(u1.at(-1)).toEqual({
      userId: 'u1',
      month: '2026-12',
      leadsTouched: 1,
      dealsWon: 1,
      wonMinor: 100_000_00,
      targetMinor: 500_000_00,
    });
    expect(u1.find((point) => point.month === '2026-11')).toEqual({
      userId: 'u1',
      month: '2026-11',
      leadsTouched: 1,
      dealsWon: 0,
      wonMinor: 0,
      targetMinor: 0,
    });
    expect(payload.history).toHaveLength(12);
  });

  it('takes the day boundary from Cairo, not from UTC', () => {
    // 1 December 00:00 in Cairo is 30 November 22:00 UTC.
    expect(cairoDayStart('2026-12-01')).toBe('2026-11-30T22:00:00.000Z');
    // And in summer the same wall clock is 21:00 UTC.
    expect(cairoDayStart('2026-07-01')).toBe('2026-06-30T21:00:00.000Z');
  });
});
