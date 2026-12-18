import { describe, expect, it } from 'vitest';
import { isPermissionError, mapAuthErrorToArabic, mapErrorToArabic } from './errors';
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

describe('mapAuthErrorToArabic', () => {
  it('says the email or the password is wrong when the sign-in is refused', () => {
    expect(
      mapAuthErrorToArabic({
        name: 'AuthApiError',
        code: 'invalid_credentials',
        status: 400,
        message: 'Invalid login credentials',
      })
    ).toBe(ar.auth.errors.wrongCredentials);
    // The same refusal from an auth client that only sends the sentence.
    expect(mapAuthErrorToArabic(new Error('Invalid login credentials'))).toBe(
      ar.auth.errors.wrongCredentials
    );
  });

  it('keeps a real failure out of the rejection sentence', () => {
    expect(
      mapAuthErrorToArabic({
        name: 'AuthRetryableFetchError',
        status: 0,
        message: 'Failed to fetch',
      })
    ).toBe(ar.auth.errors.unreachable);
    expect(mapAuthErrorToArabic({ status: 500, message: 'boom' })).toBe(ar.auth.errors.generic);
    expect(mapAuthErrorToArabic(new Error('unexpected'))).toBe(ar.auth.errors.generic);
    expect(mapAuthErrorToArabic(null)).toBe(ar.auth.errors.generic);
  });

  it('covers the other answers the auth server gives', () => {
    expect(mapAuthErrorToArabic({ code: 'email_not_confirmed' })).toBe(
      ar.auth.errors.emailNotConfirmed
    );
    expect(mapAuthErrorToArabic({ code: 'user_already_exists' })).toBe(ar.auth.errors.emailTaken);
    expect(mapAuthErrorToArabic({ code: 'weak_password' })).toBe(ar.auth.errors.weakPassword);
    expect(mapAuthErrorToArabic({ code: 'email_address_invalid' })).toBe(ar.auth.errors.badEmail);
    expect(mapAuthErrorToArabic({ code: 'over_request_rate_limit', status: 429 })).toBe(
      ar.auth.errors.tooManyTries
    );
    expect(mapAuthErrorToArabic({ code: 'signup_disabled' })).toBe(ar.auth.errors.signUpClosed);
    expect(mapAuthErrorToArabic({ code: 'user_banned' })).toBe(ar.auth.errors.accountStopped);
    expect(mapAuthErrorToArabic({ code: 'session_not_found' })).toBe(ar.auth.errors.sessionOver);
  });

  it('never reaches the loading line', () => {
    for (const answer of [
      { code: 'invalid_credentials' },
      { status: 400 },
      { code: 'weird' },
      new Error('x'),
      null,
    ]) {
      expect(mapAuthErrorToArabic(answer)).not.toBe(ar.errors.genericLoad);
    }
  });
});
