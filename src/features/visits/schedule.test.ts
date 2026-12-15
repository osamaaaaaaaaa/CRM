import { describe, expect, it } from 'vitest';
import { visitBucket } from './schedule';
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
