import { describe, expect, it } from 'vitest';
import { bucketSizeForDays, dayCount, resolveRange, shiftKey } from './range';

// Cairo is UTC+2 in December and UTC+3 in July, so the same preset has to
// produce a different offset in each season.
const WINTER_NOON = new Date('2026-12-15T08:00:00Z');
const SUMMER_NOON = new Date('2026-07-10T09:00:00Z');

describe('resolveRange', () => {
  it('last_7 covers today and the six days before it, ending at the next Cairo midnight', () => {
    const bounds = resolveRange('last_7', WINTER_NOON);

    expect(bounds.fromKey).toBe('2026-12-09');
    expect(bounds.toKey).toBe('2026-12-15');
    expect(bounds.days).toBe(7);
    expect(bounds.fromIso).toBe('2026-12-08T22:00:00.000Z');
    expect(bounds.toIso).toBe('2026-12-15T22:00:00.000Z');
  });

  it('keeps the Cairo offset of the season', () => {
    const bounds = resolveRange('last_7', SUMMER_NOON);

    expect(bounds.fromKey).toBe('2026-07-04');
    expect(bounds.fromIso).toBe('2026-07-03T21:00:00.000Z');
    expect(bounds.toIso).toBe('2026-07-10T21:00:00.000Z');
  });

  it('this_month starts on the first day of the Cairo month', () => {
    const bounds = resolveRange('this_month', WINTER_NOON);

    expect(bounds.fromKey).toBe('2026-12-01');
    expect(bounds.toKey).toBe('2026-12-15');
    expect(bounds.days).toBe(15);
  });

  it('last_month spans the whole previous month, across a year boundary', () => {
    const bounds = resolveRange('last_month', new Date('2027-01-05T08:00:00Z'));

    expect(bounds.fromKey).toBe('2026-12-01');
    expect(bounds.toKey).toBe('2026-12-31');
    expect(bounds.days).toBe(31);
  });

  it('uses a valid custom range as given', () => {
    const bounds = resolveRange('custom', WINTER_NOON, {
      from: '2026-11-01',
      to: '2026-11-30',
    });

    expect(bounds.fromKey).toBe('2026-11-01');
    expect(bounds.toKey).toBe('2026-11-30');
    expect(bounds.days).toBe(30);
  });

  it('falls back to the last 30 days when the custom range is incomplete or backwards', () => {
    const incomplete = resolveRange('custom', WINTER_NOON, { from: '2026-11-01' });
    expect(incomplete.fromKey).toBe('2026-11-16');
    expect(incomplete.toKey).toBe('2026-12-15');

    const backwards = resolveRange('custom', WINTER_NOON, {
      from: '2026-12-10',
      to: '2026-12-01',
    });
    expect(backwards.fromKey).toBe('2026-11-16');
    expect(backwards.toKey).toBe('2026-12-15');
  });
});

describe('shiftKey', () => {
  it('crosses a month and a year without a timezone', () => {
    expect(shiftKey('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftKey('2026-03-01', -1)).toBe('2026-02-28');
    expect(shiftKey('2028-03-01', -1)).toBe('2028-02-29');
  });
});

describe('dayCount', () => {
  it('counts both ends', () => {
    expect(dayCount('2026-12-01', '2026-12-01')).toBe(1);
    expect(dayCount('2026-12-01', '2026-12-31')).toBe(31);
  });
});

describe('bucketSizeForDays', () => {
  it('rolls a long range up so the bars stay readable', () => {
    expect(bucketSizeForDays(7)).toBe('day');
    expect(bucketSizeForDays(31)).toBe('day');
    expect(bucketSizeForDays(32)).toBe('week');
    expect(bucketSizeForDays(120)).toBe('week');
    expect(bucketSizeForDays(365)).toBe('month');
  });
});
