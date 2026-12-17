import { describe, expect, it } from 'vitest';
import { addCairoDays, cairoDateKey, cairoDayStart } from './schedule';

/**
 * The tabs on the visits and reminders screens are windows on Cairo calendar days. If these
 * two helpers drift, "today" quietly becomes "yesterday" for anyone whose browser is not in
 * Cairo, and the counts on the tabs stop matching the rows behind them.
 */
describe('cairoDayStart', () => {
  it('is midnight in Cairo, not midnight UTC', () => {
    // 2026-12-17T21:30Z is 2026-12-17 23:30 in Cairo (UTC+2 in winter).
    const start = cairoDayStart(new Date('2026-12-17T21:30:00Z'));
    expect(start.toISOString()).toBe('2026-12-16T22:00:00.000Z');
    expect(cairoDateKey(start)).toBe('2026-12-17');
  });

  it('keeps an instant just after Cairo midnight on its own day', () => {
    // 2026-12-17T22:30Z is 2026-12-18 00:30 in Cairo.
    const instant = new Date('2026-12-17T22:30:00Z');
    const start = cairoDayStart(instant);
    expect(start.toISOString()).toBe('2026-12-17T22:00:00.000Z');
    expect(cairoDateKey(start)).toBe('2026-12-18');
  });

  it('uses the summer offset when Cairo is on daylight saving time', () => {
    // 2026-07-15 12:00 in Cairo is 09:00Z (UTC+3 in summer).
    const start = cairoDayStart(new Date('2026-07-15T09:00:00Z'));
    expect(start.toISOString()).toBe('2026-07-14T21:00:00.000Z');
    expect(cairoDateKey(start)).toBe('2026-07-15');
  });
});

describe('addCairoDays', () => {
  it('lands on the next Cairo midnight', () => {
    const next = addCairoDays(new Date('2026-12-17T21:30:00Z'), 1);
    expect(next.toISOString()).toBe('2026-12-17T22:00:00.000Z');
    expect(cairoDateKey(next)).toBe('2026-12-18');
  });

  it('crosses a month boundary', () => {
    const next = addCairoDays(new Date('2026-12-31T12:00:00Z'), 1);
    expect(cairoDateKey(next)).toBe('2027-01-01');
  });

  it('goes backwards too', () => {
    const previous = addCairoDays(new Date('2026-12-17T12:00:00Z'), -1);
    expect(cairoDateKey(previous)).toBe('2026-12-16');
  });

  it('returns the same day for zero', () => {
    const same = addCairoDays(new Date('2026-12-17T12:00:00Z'), 0);
    expect(same.toISOString()).toBe(cairoDayStart(new Date('2026-12-17T12:00:00Z')).toISOString());
  });
});
