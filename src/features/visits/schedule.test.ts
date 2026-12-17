import { describe, expect, it } from 'vitest';
import { effectiveScheduledAt, visitBucket } from './schedule';
import type { UnitVisit } from './types';

function visit(scheduledAt: string, status = 'scheduled'): UnitVisit {
  return {
    id: 'v1',
    tenant_id: 't1',
    unit_id: null,
    lead_id: 'l1',
    contact_id: null,
    title: null,
    scheduled_at: scheduledAt,
    duration_minutes: 30,
    status,
    outcome: null,
    notes: null,
    assigned_to: null,
    activity_id: null,
    completed_at: null,
    created_by: 'user',
    created_at: '2026-12-15T10:00:00.000Z',
    updated_at: '2026-12-15T10:00:00.000Z',
  };
}

// 2026-12-16 12:00 in Cairo is 10:00 UTC.
const now = new Date('2026-12-16T10:00:00.000Z');

describe('a visit reads its time from the activity it mirrors', () => {
  it('uses the linked activity when the two disagree', () => {
    // The production row: the visit was written 20:41Z, its activity says 18:41Z.
    const stored = { ...visit('2026-12-14T20:41:46.737Z'), activity_id: 'a1' };
    const due = new Map([['a1', '2026-12-14T18:41:00.000Z']]);
    expect(effectiveScheduledAt(stored, due)).toBe('2026-12-14T18:41:00.000Z');
  });

  it('falls back to the visit when it has no activity', () => {
    expect(effectiveScheduledAt(visit('2026-12-14T20:41:46.737Z'), new Map())).toBe(
      '2026-12-14T20:41:46.737Z'
    );
  });

  it('buckets by the same moment it prints', () => {
    // Stored, the visit is yesterday; its activity says tomorrow morning. The screen files it
    // under what it prints, so the bucket and the printed time never disagree.
    const stored = { ...visit('2026-12-15T20:41:00.000Z'), activity_id: 'a2' };
    const due = new Map([['a2', '2026-12-17T07:00:00.000Z']]);
    expect(visitBucket(stored, now, due)).toBe('upcoming');
    expect(visitBucket(stored, now)).toBe('past');
  });
});

describe('visit buckets', () => {
  it('puts a visit later today under today', () => {
    expect(visitBucket(visit('2026-12-16T17:00:00.000Z'), now)).toBe('today');
  });

  it('keeps a late evening visit in Cairo on the right day', () => {
    // 22:30 Cairo on the 16th is 20:30 UTC, still today in Cairo.
    expect(visitBucket(visit('2026-12-16T20:30:00.000Z'), now)).toBe('today');
  });

  it('puts tomorrow under upcoming and yesterday under past', () => {
    expect(visitBucket(visit('2026-12-17T09:00:00.000Z'), now)).toBe('upcoming');
    expect(visitBucket(visit('2026-12-15T09:00:00.000Z'), now)).toBe('past');
  });
});
