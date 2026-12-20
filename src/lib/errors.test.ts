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

  it('says a save was refused instead of saying the page failed to load', () => {
    expect(mapErrorToArabic(new Error('unexpected'), 'save')).toBe(ar.errors.refusedSave);
    expect(mapErrorToArabic({ code: '23514' }, 'save')).toBe(ar.errors.checkRefused);
    expect(mapErrorToArabic({ code: '23503', message: 'violates foreign key constraint' })).toBe(
      ar.errors.linkedRecord
    );
  });

  it('names the cause for the refusals the new screens hit', () => {
    expect(
      mapErrorToArabic(
        { code: '23514', message: 'commission_shares_exceed_the_commission' },
        'save'
      )
    ).toBe(ar.errors.causes.commission_shares_exceed_the_commission);
    expect(mapErrorToArabic({ code: '23514', message: 'approval_already_decided' }, 'save')).toBe(
      ar.errors.causes.approval_already_decided
    );
    expect(mapErrorToArabic({ code: '23514', message: 'subject_required' }, 'save')).toBe(
      ar.errors.causes.subject_required
    );
    expect(mapErrorToArabic({ code: '23503', message: 'invoice_not_found' }, 'save')).toBe(
      ar.errors.causes.invoice_not_found
    );
    expect(mapErrorToArabic({ code: '22023', message: 'bad_portal' }, 'save')).toBe(
      ar.errors.causes.bad_portal
    );
    expect(mapErrorToArabic({ code: '42501', message: 'viewer_cannot_write' }, 'save')).toBe(
      ar.errors.causes.viewer_cannot_write
    );
    expect(mapErrorToArabic({ code: '23505', message: 'unit_already_held' }, 'save')).toBe(
      ar.errors.causes.unit_already_held
    );
    expect(mapErrorToArabic({ code: 'P0002', message: 'hold_not_found' }, 'save')).toBe(
      ar.errors.causes.hold_not_found
    );
  });

  it('keeps the stage message for the stage delete only', () => {
    expect(
      mapErrorToArabic({
        code: '23503',
        message:
          'update or delete on table "deal_stages" violates foreign key constraint "deals_stage_id_fkey" on table "deals"',
      })
    ).toBe(ar.errors.stageInUse);
  });

  it('tells a dropped connection apart from a refusal', () => {
    expect(mapErrorToArabic({ message: 'TypeError: Failed to fetch' })).toBe(ar.errors.network);
    expect(mapErrorToArabic({ message: 'TypeError: Failed to fetch' }, 'save')).toBe(
      ar.errors.network
    );
  });

  it('has a sentence of its own for every message the migrations raise', () => {
    // The regression this guards: a new `raise exception` added to a migration without a line
    // in `ar.errors.causes` used to reach the person as «حصلت مشكلة في التحميل» in a save form.
    // The SQL is pulled in by the bundler, so this test needs no Node types and no cwd.
    const migrations = import.meta.glob('../../supabase/migrations/*.sql', {
      query: '?raw',
      import: 'default',
      eager: true,
    }) as Record<string, string>;
    const files = Object.keys(migrations);
    expect(files.length).toBeGreaterThan(0);

    const missing: string[] = [];
    for (const file of files) {
      const sql = migrations[file] ?? '';
      for (const match of sql.matchAll(/raise\s+exception\s+(.*?);/gis)) {
        const statement = match[1] ?? '';
        const code = /errcode\s*=\s*'([0-9A-Z]+)'/i.exec(statement)?.[1] ?? '';
        const quoted = /'((?:[^']|'')*)'/.exec(statement)?.[1]?.replace(/''/g, "'") ?? '';
        if (!quoted) continue;
        // `format('fragment: %s', …)` raises the fragment plus a value.
        const message = quoted.replace(/:\s*%.*$/, '');
        const answer = mapErrorToArabic({ code, message }, 'save');
        if (answer === ar.errors.refusedSave) missing.push(`${file}: ${code} ${message}`);
      }
    }
    expect(missing).toEqual([]);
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
