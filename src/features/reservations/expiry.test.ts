import { describe, expect, it } from 'vitest';
import { holdBucket, hoursLeft, remainingLabel } from './expiry';
import type { UnitHold } from './types';

function hold(patch: Partial<UnitHold>): UnitHold {
  return {
    id: 'h1',
    tenant_id: 't1',
    unit_id: 'u1',
    lead_id: null,
    contact_id: null,
    deal_id: null,
    customer_name: null,
    customer_phone: null,
    expires_at: '2026-12-16T10:00:00.000Z',
    status: 'active',
    released_at: null,
    release_reason: null,
    note: null,
    created_by: 'user',
    created_at: '2026-12-15T10:00:00.000Z',
    updated_at: '2026-12-15T10:00:00.000Z',
    ...patch,
  };
}

const now = new Date('2026-12-16T08:00:00.000Z');

describe('hold expiry', () => {
  it('counts a hold that has run out as finished even while the row still says active', () => {
    expect(holdBucket(hold({ expires_at: '2026-12-16T07:59:00.000Z' }), now)).toBe('finished');
  });

  it('flags a hold that ends within six hours', () => {
    expect(holdBucket(hold({ expires_at: '2026-12-16T12:00:00.000Z' }), now)).toBe('ending');
    expect(holdBucket(hold({ expires_at: '2026-12-18T08:00:00.000Z' }), now)).toBe('active');
  });

  it('ignores the expiry of a hold that was released', () => {
    expect(
      holdBucket(hold({ status: 'released', expires_at: '2026-12-20T08:00:00.000Z' }), now)
    ).toBe('finished');
  });

  it('rounds hours up and speaks in days for whole-day holds', () => {
    expect(hoursLeft('2026-12-16T08:30:00.000Z', now)).toBe(1);
    expect(remainingLabel('2026-12-19T08:00:00.000Z', now)).toEqual({ value: 3, unit: 'days' });
    expect(remainingLabel('2026-12-16T13:00:00.000Z', now)).toEqual({ value: 5, unit: 'hours' });
  });
});
