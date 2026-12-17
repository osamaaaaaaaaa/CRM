import { describe, expect, it } from 'vitest';
import { parseDateTimeInput, parseDayInput, toDateTimeInput, toDayInput } from './dateInput';

describe('day input', () => {
  it('writes and reads the day-first order an Arabic screen uses', () => {
    expect(toDayInput('2026-12-14')).toBe('14/12/2026');
    expect(parseDayInput('14/12/2026')).toBe('2026-12-14');
    expect(parseDayInput('1/2/2026')).toBe('2026-02-01');
  });

  it('reads Arabic-Indic digits the way the product prints them', () => {
    expect(parseDayInput('٣١/١٢/٢٠٢٦')).toBe('2026-12-31');
    expect(parseDateTimeInput('١٤/١٢/٢٠٢٦ ٢٠:٤١')).toBe('2026-12-14T18:41:00.000Z');
  });

  it('refuses a day that does not exist', () => {
    expect(parseDayInput('31/02/2026')).toBeNull();
    expect(parseDayInput('14/13/2026')).toBeNull();
    expect(parseDayInput('14/12')).toBeNull();
    expect(parseDayInput('')).toBeNull();
  });
});

describe('moment input', () => {
  it('prints an instant as the Cairo wall clock', () => {
    // 20:41 in Cairo is 18:41 UTC.
    expect(toDateTimeInput('2026-12-14T18:41:00.000Z')).toBe('14/12/2026 20:41');
  });

  it('reads a typed moment as Cairo wall clock, whatever the browser timezone is', () => {
    expect(parseDateTimeInput('14/12/2026 20:41')).toBe('2026-12-14T18:41:00.000Z');
  });

  it('refuses an impossible time', () => {
    expect(parseDateTimeInput('14/12/2026 25:00')).toBeNull();
    expect(parseDateTimeInput('14/12/2026')).toBeNull();
  });
});
