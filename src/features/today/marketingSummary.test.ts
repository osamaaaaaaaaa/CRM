import { describe, expect, it } from 'vitest';
import { summariseEntries, type LeadFact } from './marketingSummary';

/** Cairo midnight for 21 December 2026, the day the screen is being read on. */
const DAY_START = new Date('2026-12-21T00:00:00+02:00');
const TODAY = '2026-12-21T09:30:00+02:00';
const YESTERDAY = '2026-12-20T18:00:00+02:00';
const LONG_AGO = '2026-10-01T10:00:00+02:00';

function lead(source: string | null, status: string, created_at: string): LeadFact {
  return { source, status, created_at };
}

describe('the marketing summary', () => {
  it('counts today from Cairo midnight, not from the UTC date', () => {
    const rows = [
      // 22:30 UTC on the 20th is 00:30 on the 21st in Cairo: today.
      lead('facebook', 'new', '2026-12-20T22:30:00Z'),
      lead('facebook', 'new', YESTERDAY),
    ];
    const summary = summariseEntries(rows, DAY_START, 90, false);
    expect(summary.enteredToday).toBe(1);
    expect(summary.enteredInWindow).toBe(2);
  });

  it('groups by source, counts the wins and the conversion', () => {
    const rows = [
      lead('facebook', 'new', TODAY),
      lead('facebook', 'won', YESTERDAY),
      lead('facebook', 'lost', LONG_AGO),
      lead('facebook', 'contacted', LONG_AGO),
      lead('website', 'won', YESTERDAY),
      lead('website', 'new', LONG_AGO),
    ];
    const summary = summariseEntries(rows, DAY_START, 90, false);
    const facebook = summary.sources.find((row) => row.source === 'facebook');
    const website = summary.sources.find((row) => row.source === 'website');
    expect(facebook).toMatchObject({ enteredToday: 1, total: 4, won: 1, conversionPercent: 25 });
    expect(website).toMatchObject({ enteredToday: 0, total: 2, won: 1, conversionPercent: 50 });
    expect(summary.enteredToday).toBe(1);
  });

  it('puts a lead with no source, or a blank one, in its own row', () => {
    const rows = [
      lead(null, 'new', TODAY),
      lead('   ', 'new', TODAY),
      lead('referral', 'new', TODAY),
    ];
    const summary = summariseEntries(rows, DAY_START, 90, false);
    expect(summary.sources).toHaveLength(2);
    expect(summary.sources.find((row) => row.source === null)?.enteredToday).toBe(2);
    expect(summary.sources.find((row) => row.source === 'referral')?.enteredToday).toBe(1);
  });

  it('puts the busiest source first and the best converting one second', () => {
    const rows = [
      lead('exhibition', 'won', LONG_AGO),
      lead('exhibition', 'won', LONG_AGO),
      lead('cold_call', 'new', TODAY),
      lead('cold_call', 'new', TODAY),
      lead('cold_call', 'new', TODAY),
      lead('referral', 'lost', LONG_AGO),
    ];
    const summary = summariseEntries(rows, DAY_START, 90, false);
    expect(summary.sources.map((row) => row.source)).toEqual([
      'cold_call',
      'exhibition',
      'referral',
    ]);
  });

  it('never divides by zero, and reports an empty day as an empty day', () => {
    const summary = summariseEntries([], DAY_START, 90, false);
    expect(summary).toEqual({
      enteredToday: 0,
      enteredInWindow: 0,
      sources: [],
      truncated: false,
      windowDays: 90,
    });
  });

  it('carries the truncation flag so the screen can say the numbers are a floor', () => {
    const summary = summariseEntries([lead('facebook', 'new', TODAY)], DAY_START, 90, true);
    expect(summary.truncated).toBe(true);
  });
});
