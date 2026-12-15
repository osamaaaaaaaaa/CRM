import { describe, expect, it } from 'vitest';
import {
  formatMoneyEGP,
  isOverdue,
  minorToEgpInput,
  parseEgpToMinor,
  toWhatsAppUrl,
} from './format';

describe('format utilities', () => {
  it('converts EGP strings to integer minor piastres and back', () => {
    expect(parseEgpToMinor('1500')).toBe(150000);
    expect(parseEgpToMinor('99.5')).toBe(9950);
    expect(parseEgpToMinor('')).toBeNull();
    expect(minorToEgpInput(150000)).toBe('1500');
    expect(minorToEgpInput(0)).toBe('');
  });

  it('formats minor piastres in EGP with western digits', () => {
    const formatted = formatMoneyEGP(250000);
    expect(formatted).toContain('2,500');
  });

  it('builds WhatsApp URLs from E.164 phone numbers', () => {
    expect(toWhatsAppUrl('+201001234567')).toBe('https://wa.me/201001234567');
    expect(toWhatsAppUrl(null)).toBeNull();
  });

  it('detects overdue incomplete tasks', () => {
    expect(isOverdue('2020-01-01T00:00:00Z', null)).toBe(true);
    expect(isOverdue('2020-01-01T00:00:00Z', '2020-01-01T01:00:00Z')).toBe(false);
  });
});
