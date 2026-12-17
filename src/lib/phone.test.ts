import { describe, expect, it } from 'vitest';
import { isPhoneInput, phoneFromInput, toPhoneInput } from './phone';

describe('phoneFromInput', () => {
  it('takes the local form every Egyptian writes', () => {
    expect(phoneFromInput('01012345678')).toBe('+201012345678');
    expect(phoneFromInput('0101 234 5678')).toBe('+201012345678');
    expect(phoneFromInput('٠١٠١٢٣٤٥٦٧٨')).toBe('+201012345678');
  });

  it('takes the international form as it is', () => {
    expect(phoneFromInput('+201012345678')).toBe('+201012345678');
    expect(phoneFromInput('+20 101 234 5678')).toBe('+201012345678');
    expect(phoneFromInput('+971501234567')).toBe('+971501234567');
  });

  it('refuses what cannot be a number', () => {
    expect(phoneFromInput('')).toBeNull();
    expect(phoneFromInput('   ')).toBeNull();
    expect(phoneFromInput('0101')).toBeNull();
    expect(phoneFromInput('مش رقم')).toBeNull();
  });
});

describe('toPhoneInput', () => {
  it('shows an Egyptian number the local way', () => {
    expect(toPhoneInput('+201012345678')).toBe('01012345678');
  });

  it('leaves another country in its international shape', () => {
    expect(toPhoneInput('+971501234567')).toBe('+971501234567');
  });

  it('shows nothing for an empty field', () => {
    expect(toPhoneInput(null)).toBe('');
    expect(toPhoneInput('')).toBe('');
  });

  it('survives a round trip, so a saved number reads back the way it was typed', () => {
    const typed = '01012345678';
    expect(toPhoneInput(phoneFromInput(typed))).toBe(typed);
  });
});

describe('isPhoneInput', () => {
  it('accepts a blank field and both written forms', () => {
    expect(isPhoneInput('')).toBe(true);
    expect(isPhoneInput('01012345678')).toBe(true);
    expect(isPhoneInput('+201012345678')).toBe(true);
  });

  it('rejects a number that cannot be stored', () => {
    expect(isPhoneInput('123')).toBe(false);
    expect(isPhoneInput('كلام')).toBe(false);
  });
});
