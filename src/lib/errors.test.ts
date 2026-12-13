import { describe, expect, it } from 'vitest';
import { isPermissionError, mapErrorToArabic } from './errors';
import { ar } from '../i18n/ar';

describe('mapErrorToArabic', () => {
  it('maps permission errors', () => {
    expect(mapErrorToArabic({ code: '42501' })).toBe(ar.errors.notPermitted);
    expect(isPermissionError({ code: '42501' })).toBe(true);
  });

  it('maps duplicate and RPC errors', () => {
    expect(mapErrorToArabic({ code: '23505' })).toBe(ar.errors.duplicate);
    expect(mapErrorToArabic({ message: 'already_in_tenant', code: '23505' })).toBe(
      ar.errors.alreadyInTenant
    );
    expect(mapErrorToArabic({ code: 'P0002', message: 'user_not_found' })).toBe(
      ar.errors.userNotFound
    );
    expect(mapErrorToArabic({ code: '28000' })).toBe(ar.errors.sessionExpired);
  });

  it('falls back to generic load error', () => {
    expect(mapErrorToArabic(new Error('unexpected'))).toBe(ar.errors.genericLoad);
  });
});
