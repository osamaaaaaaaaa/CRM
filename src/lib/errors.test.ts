import { describe, expect, it } from 'vitest';
import { isPermissionError, mapAuthErrorToArabic, mapErrorToArabic } from './errors';
import { t } from '../i18n';

describe('mapErrorToArabic', () => {
  it('maps permission errors', () => {
    expect(mapErrorToArabic({ code: '42501' })).toBe(t.errors.notPermitted);
    expect(isPermissionError({ code: '42501' })).toBe(true);
  });

  it('maps duplicate and RPC errors', () => {
    expect(mapErrorToArabic({ code: '23505' })).toBe(t.errors.duplicate);
    expect(mapErrorToArabic({ message: 'already_in_tenant', code: '23505' })).toBe(
      t.errors.alreadyInTenant
    );
    expect(mapErrorToArabic({ code: 'P0002', message: 'user_not_found' })).toBe(
      t.errors.userNotFound
    );
    expect(mapErrorToArabic({ code: '28000' })).toBe(t.errors.sessionExpired);
  });

  it('falls back to generic load error', () => {
    expect(mapErrorToArabic(new Error('unexpected'))).toBe(t.errors.genericLoad);
  });

  it('says a save was refused instead of saying the page failed to load', () => {
    expect(mapErrorToArabic(new Error('unexpected'), 'save')).toBe(t.errors.refusedSave);
    expect(mapErrorToArabic({ code: '23514' }, 'save')).toBe(t.errors.checkRefused);
    // The broker form's own refusal: a phone the column cannot store says what to type.
    expect(
      mapErrorToArabic(
        {
          code: '23514',
          message: 'new row for relation "brokers" violates check constraint "brokers_phone_check"',
        },
        'save'
      )
    ).toBe(t.validation.invalidPhone);
    expect(mapErrorToArabic({ code: '23503', message: 'violates foreign key constraint' })).toBe(
      t.errors.linkedRecord
    );
  });

  it('names the cause for the refusals the new screens hit', () => {
    expect(
      mapErrorToArabic(
        { code: '23514', message: 'commission_shares_exceed_the_commission' },
        'save'
      )
    ).toBe(t.errors.causes.commission_shares_exceed_the_commission);
    expect(mapErrorToArabic({ code: '23514', message: 'approval_already_decided' }, 'save')).toBe(
      t.errors.causes.approval_already_decided
    );
    expect(mapErrorToArabic({ code: '23514', message: 'subject_required' }, 'save')).toBe(
      t.errors.causes.subject_required
    );
    expect(mapErrorToArabic({ code: '23503', message: 'invoice_not_found' }, 'save')).toBe(
      t.errors.causes.invoice_not_found
    );
    expect(mapErrorToArabic({ code: '22023', message: 'bad_portal' }, 'save')).toBe(
      t.errors.causes.bad_portal
    );
    expect(mapErrorToArabic({ code: '42501', message: 'viewer_cannot_write' }, 'save')).toBe(
      t.errors.causes.viewer_cannot_write
    );
    expect(mapErrorToArabic({ code: '23505', message: 'unit_already_held' }, 'save')).toBe(
      t.errors.causes.unit_already_held
    );
    expect(mapErrorToArabic({ code: 'P0002', message: 'hold_not_found' }, 'save')).toBe(
      t.errors.causes.hold_not_found
    );
  });

  it('keeps the stage message for the stage delete only', () => {
    expect(
      mapErrorToArabic({
        code: '23503',
        message:
          'update or delete on table "deal_stages" violates foreign key constraint "deals_stage_id_fkey" on table "deals"',
      })
    ).toBe(t.errors.stageInUse);
  });

  it('tells a dropped connection apart from a refusal', () => {
    expect(mapErrorToArabic({ message: 'TypeError: Failed to fetch' })).toBe(t.errors.network);
    expect(mapErrorToArabic({ message: 'TypeError: Failed to fetch' }, 'save')).toBe(
      t.errors.network
    );
  });

  it('has a sentence of its own for every message the migrations raise', () => {
    // The regression this guards: a new `raise exception` added to a migration without a line
    // in `t.errors.causes` used to reach the person as «حصلت مشكلة في التحميل» in a save form.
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
        if (answer === t.errors.refusedSave) missing.push(`${file}: ${code} ${message}`);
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
    ).toBe(t.auth.errors.wrongCredentials);
    // The same refusal from an auth client that only sends the sentence.
    expect(mapAuthErrorToArabic(new Error('Invalid login credentials'))).toBe(
      t.auth.errors.wrongCredentials
    );
  });

  it('keeps a real failure out of the rejection sentence', () => {
    expect(
      mapAuthErrorToArabic({
        name: 'AuthRetryableFetchError',
        status: 0,
        message: 'Failed to fetch',
      })
    ).toBe(t.auth.errors.unreachable);
    expect(mapAuthErrorToArabic({ status: 500, message: 'boom' })).toBe(t.auth.errors.generic);
    expect(mapAuthErrorToArabic(new Error('unexpected'))).toBe(t.auth.errors.generic);
    expect(mapAuthErrorToArabic(null)).toBe(t.auth.errors.generic);
  });

  it('covers the other answers the auth server gives', () => {
    expect(mapAuthErrorToArabic({ code: 'email_not_confirmed' })).toBe(
      t.auth.errors.emailNotConfirmed
    );
    expect(mapAuthErrorToArabic({ code: 'user_already_exists' })).toBe(t.auth.errors.emailTaken);
    expect(mapAuthErrorToArabic({ code: 'weak_password' })).toBe(t.auth.errors.weakPassword);
    expect(mapAuthErrorToArabic({ code: 'email_address_invalid' })).toBe(t.auth.errors.badEmail);
    expect(mapAuthErrorToArabic({ code: 'over_request_rate_limit', status: 429 })).toBe(
      t.auth.errors.tooManyTries
    );
    expect(mapAuthErrorToArabic({ code: 'signup_disabled' })).toBe(t.auth.errors.signUpClosed);
    expect(mapAuthErrorToArabic({ code: 'user_banned' })).toBe(t.auth.errors.accountStopped);
    expect(mapAuthErrorToArabic({ code: 'session_not_found' })).toBe(t.auth.errors.sessionOver);
  });

  it('never reaches the loading line', () => {
    for (const answer of [
      { code: 'invalid_credentials' },
      { status: 400 },
      { code: 'weird' },
      new Error('x'),
      null,
    ]) {
      expect(mapAuthErrorToArabic(answer)).not.toBe(t.errors.genericLoad);
    }
  });
});
