import { describe, expect, it } from 'vitest';
import {
  normalizeEmail,
  normalizePhone,
  normalizeText,
  parseAmountToMinor,
  toWesternDigits,
} from './normalize';

describe('toWesternDigits', () => {
  it('maps Arabic-Indic and extended Arabic-Indic digits', () => {
    expect(toWesternDigits('٠١٢٣٤٥٦٧٨٩')).toBe('0123456789');
    expect(toWesternDigits('۰۱۲۳۴۵۶۷۸۹')).toBe('0123456789');
    expect(toWesternDigits('+٢٠١٠٠١٢٣٤٥٦٧')).toBe('+201001234567');
  });

  it('leaves other characters alone', () => {
    expect(toWesternDigits('سعر 100 ج.م')).toBe('سعر 100 ج.م');
  });
});

describe('normalizeText', () => {
  it('trims, collapses whitespace and strips invisible marks', () => {
    expect(normalizeText('  أحمد \u200f  علي \n')).toBe('أحمد علي');
  });

  it('turns numbers into strings and empties nullish values', () => {
    expect(normalizeText(1500)).toBe('1500');
    expect(normalizeText(null)).toBe('');
    expect(normalizeText(undefined)).toBe('');
  });
});

describe('normalizePhone', () => {
  it('keeps international numbers', () => {
    expect(normalizePhone('+201001234567')).toBe('+201001234567');
    expect(normalizePhone('+20 100 123 4567')).toBe('+201001234567');
    expect(normalizePhone('+971 50 123 4567')).toBe('+971501234567');
  });

  it('adds the Egyptian country code to local numbers', () => {
    expect(normalizePhone('01001234567')).toBe('+201001234567');
    expect(normalizePhone('(010) 0123 4567')).toBe('+201001234567');
    expect(normalizePhone('1001234567')).toBe('+201001234567');
    expect(normalizePhone('00201001234567')).toBe('+201001234567');
  });

  it('reads Arabic-Indic digits', () => {
    expect(normalizePhone('٠١٠٠١٢٣٤٥٦٧')).toBe('+201001234567');
  });

  it('rejects values that cannot be a phone', () => {
    expect(normalizePhone('')).toBeNull();
    expect(normalizePhone('0123')).toBeNull();
    expect(normalizePhone('abc')).toBeNull();
    expect(normalizePhone('+0123456789')).toBeNull();
  });
});

describe('normalizeEmail', () => {
  it('trims and lowercases', () => {
    expect(normalizeEmail('  Mona@Example.COM ')).toBe('mona@example.com');
  });

  it('rejects malformed addresses', () => {
    expect(normalizeEmail('mona@example')).toBeNull();
    expect(normalizeEmail('not an email')).toBeNull();
    expect(normalizeEmail('')).toBeNull();
  });
});

describe('parseAmountToMinor', () => {
  it('converts EGP text to integer piastres', () => {
    expect(parseAmountToMinor('1500')).toBe(150000);
    expect(parseAmountToMinor('1,500.50')).toBe(150050);
    expect(parseAmountToMinor('١٥٠٠')).toBe(150000);
    expect(parseAmountToMinor('1500 ج.م')).toBe(150000);
    expect(parseAmountToMinor('1.500')).toBe(150000);
  });

  it('rejects empty, negative and non-numeric values', () => {
    expect(parseAmountToMinor('')).toBeNull();
    expect(parseAmountToMinor('-50')).toBeNull();
    expect(parseAmountToMinor('مش رقم')).toBeNull();
  });
});
