import { describe, expect, it } from 'vitest';
import {
  isMonthKey,
  lastDayKey,
  monthBounds,
  monthKeyOf,
  monthKeyOfDate,
  monthLabel,
  monthProgressPct,
  shiftMonthKey,
} from './month';

describe('monthKeyOf', () => {
  it('reads the month on Cairo wall clock, not UTC', () => {
    // 22:30 UTC on 30 November is already 00:30 on 1 December in Cairo (UTC+2 in winter).
    expect(monthKeyOf(new Date('2026-11-30T22:30:00Z'))).toBe('2026-12');
    expect(monthKeyOf(new Date('2026-11-30T09:00:00Z'))).toBe('2026-11');
  });
});

describe('shiftMonthKey', () => {
  it('crosses the year in both directions', () => {
    expect(shiftMonthKey('2026-12', 1)).toBe('2027-01');
    expect(shiftMonthKey('2026-01', -1)).toBe('2025-12');
    expect(shiftMonthKey('2026-12', 0)).toBe('2026-12');
    expect(shiftMonthKey('2026-06', -18)).toBe('2024-12');
  });
});

describe('lastDayKey', () => {
  it('knows short months and leap years', () => {
    expect(lastDayKey('2026-02')).toBe('2026-02-28');
    expect(lastDayKey('2028-02')).toBe('2028-02-29');
    expect(lastDayKey('2026-12')).toBe('2026-12-31');
    expect(lastDayKey('2026-04')).toBe('2026-04-30');
  });
});

describe('monthBounds', () => {
  it('is the whole Cairo month, ending at the first instant of the next one', () => {
    const bounds = monthBounds('2026-12');
    expect(bounds.fromKey).toBe('2026-12-01');
    expect(bounds.toKey).toBe('2026-12-31');
    expect(bounds.days).toBe(31);
    expect(bounds.fromIso).toBe('2026-11-30T22:00:00.000Z');
    expect(bounds.toIso).toBe('2026-12-31T22:00:00.000Z');
  });
});

describe('monthLabel', () => {
  it('names the month in Arabic with western digits', () => {
    const label = monthLabel('2026-12');
    expect(label).toContain('2026');
    expect(label).not.toMatch(/[\u0660-\u0669]/);
  });
});

describe('monthKeyOfDate', () => {
  it('reads the month off a stored date column', () => {
    expect(monthKeyOfDate('2026-12-20')).toBe('2026-12');
    expect(monthKeyOfDate('2027-01-01')).toBe('2027-01');
  });
});

describe('monthProgressPct', () => {
  it('measures how much of the month has passed in Cairo', () => {
    expect(monthProgressPct(new Date('2026-12-16T10:00:00Z'), '2026-12')).toBe(52);
    expect(monthProgressPct(new Date('2026-11-20T10:00:00Z'), '2026-12')).toBe(0);
    expect(monthProgressPct(new Date('2027-01-05T10:00:00Z'), '2026-12')).toBe(100);
  });
});

describe('isMonthKey', () => {
  it('accepts only yyyy-mm', () => {
    expect(isMonthKey('2026-12')).toBe(true);
    expect(isMonthKey('2026-12-01')).toBe(false);
    expect(isMonthKey(undefined)).toBe(false);
  });
});
