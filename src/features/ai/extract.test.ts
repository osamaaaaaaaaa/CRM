import { describe, expect, it } from 'vitest';
import { ar } from '../../i18n/ar';
import {
  normalizePhone,
  parseBudgetEgp,
  resolveCityKey,
  resolveSourceKey,
  toLeadPatch,
} from './extract';
import type { AiExtraction } from './types';

function extraction(overrides: Partial<AiExtraction> = {}): AiExtraction {
  return {
    name: 'سارة محمود',
    company: null,
    jobTitle: null,
    phone: null,
    email: null,
    source: null,
    city: null,
    interest: null,
    budgetEgp: null,
    ...overrides,
  };
}

describe('normalizePhone', () => {
  it('turns a local Egyptian number into an international one', () => {
    expect(normalizePhone('01012345678')).toBe('+201012345678');
  });

  it('accepts a number that already has the country code', () => {
    expect(normalizePhone('201012345678')).toBe('+201012345678');
    expect(normalizePhone('00201012345678')).toBe('+201012345678');
  });

  it('strips spaces, dashes and brackets', () => {
    expect(normalizePhone('+20 (101) 234-5678')).toBe('+201012345678');
  });

  it('keeps a foreign number with a plus', () => {
    expect(normalizePhone('+971501234567')).toBe('+971501234567');
  });

  it('refuses what is not a phone number', () => {
    expect(normalizePhone('')).toBeNull();
    expect(normalizePhone(null)).toBeNull();
    expect(normalizePhone('اتصل بعد الضهر')).toBeNull();
    expect(normalizePhone('123')).toBeNull();
  });
});

describe('parseBudgetEgp', () => {
  it('keeps the digits of a formatted amount', () => {
    expect(parseBudgetEgp('12,000')).toBe('12000');
    expect(parseBudgetEgp('12000 ج.م')).toBe('12000');
    expect(parseBudgetEgp('9000.75')).toBe('9000');
  });

  it('reads Arabic-Indic digits', () => {
    expect(parseBudgetEgp('١٢٥٠٠')).toBe('12500');
  });

  it('refuses a missing or impossible budget', () => {
    expect(parseBudgetEgp('')).toBeNull();
    expect(parseBudgetEgp('مش متحدد')).toBeNull();
    expect(parseBudgetEgp('0')).toBeNull();
  });
});

describe('resolveSourceKey / resolveCityKey', () => {
  it('accepts the database key', () => {
    expect(resolveSourceKey('whatsapp')).toBe('whatsapp');
    expect(resolveCityKey('giza')).toBe('giza');
  });

  it('accepts the Arabic label the model may answer with', () => {
    expect(resolveSourceKey(ar.common.sources.referral)).toBe('referral');
    expect(resolveCityKey(ar.common.cities.alexandria)).toBe('alexandria');
  });

  it('refuses anything it cannot place', () => {
    expect(resolveSourceKey('من التليفون')).toBeNull();
    expect(resolveCityKey('دبي')).toBeNull();
    expect(resolveSourceKey(null)).toBeNull();
  });
});

describe('toLeadPatch', () => {
  it('fills every field it could read', () => {
    const { patch, filled } = toLeadPatch(
      extraction({
        company: 'النور',
        jobTitle: 'مديرة',
        phone: '01012345678',
        email: 'sara@example.com',
        source: 'whatsapp',
        city: 'cairo',
        interest: 'عايزة عرض سعر',
        budgetEgp: '12000',
      }),
      ''
    );

    expect(patch).toEqual({
      name: 'سارة محمود',
      company_name: 'النور',
      job_title: 'مديرة',
      phone: '+201012345678',
      whatsapp: '+201012345678',
      email: 'sara@example.com',
      source: 'whatsapp',
      city: 'cairo',
      amount_egp: '12000',
      notes: 'عايزة عرض سعر',
    });
    expect(filled).toContain('phone');
    expect(filled).toContain('whatsapp');
    expect(filled).toHaveLength(10);
  });

  it('writes nothing it did not read', () => {
    const { patch, filled } = toLeadPatch(extraction({ name: null }), '');
    expect(patch).toEqual({});
    expect(filled).toEqual([]);
  });

  it('keeps what the user already typed in the notes', () => {
    const { patch } = toLeadPatch(extraction({ interest: 'محتاجة تركيب' }), 'اتصلت بيه امبارح');
    expect(patch.notes).toBe('اتصلت بيه امبارح\nمحتاجة تركيب');
  });

  it('drops an invalid email but keeps the rest', () => {
    const { patch } = toLeadPatch(extraction({ email: 'sara@' }), '');
    expect(patch.email).toBeUndefined();
    expect(patch.name).toBe('سارة محمود');
  });

  it('caps a very long name at the column limit', () => {
    const { patch } = toLeadPatch(extraction({ name: 'ا'.repeat(200) }), '');
    expect(patch.name).toHaveLength(160);
  });
});
