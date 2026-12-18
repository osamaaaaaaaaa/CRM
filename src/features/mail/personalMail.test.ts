// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  decryptCredential,
  encryptCredential,
  messageMatches,
  recordRef,
  searchWindow,
} from '../../../supabase/functions/mail/guard';
import { encodeUtf8, type ParsedMail } from '../../../supabase/functions/mail/gmail';
import { gmailScopes } from '../../../supabase/functions/mail/provider';

const tenant = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const user = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const recordId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const accountId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const nonce = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const other = 'ffffffff-ffff-4fff-8fff-ffffffffffff';
const address = 'buyer@example.test';
const mailbox = 'personal@gmail.example';
const secret = btoa(
  String.fromCharCode(...encodeUtf8('fixture-only-32-byte-encrypt-key!').slice(0, 32))
);
const ref = { kind: 'lead', recordId, address };

async function runEdge(fetcher: typeof fetch) {
  const variables: Record<string, string> = {
    SUPABASE_URL: 'https://db.example.test',
    SUPABASE_ANON_KEY: 'synthetic-public',
    SUPABASE_SERVICE_ROLE_KEY: 'synthetic-internal',
    APP_URL: 'https://app.example.test',
    GOOGLE_CLIENT_ID: 'synthetic-client',
    GOOGLE_CLIENT_SECRET: 'synthetic-oauth-secret',
    MAIL_CREDENTIAL_KEY: secret,
    MAIL_SYNC_SECRET: 'a-synthetic-operator-credential-123456789',
  };
  let handle: ((request: Request) => Promise<Response>) | undefined;
  vi.stubGlobal('fetch', fetcher);
  vi.stubGlobal('Deno', {
    env: { get: (key: string) => variables[key] },
    serve: (fn: typeof handle) => {
      handle = fn;
    },
  });
  await import('../../../supabase/functions/mail/index');
  if (!handle) throw new Error('handler not registered');
  return handle;
}
function decode(value: string) {
  return new TextDecoder().decode(
    Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), (x) => x.charCodeAt(0))
  );
}
function post(action: string, rest: object = {}, headers: Record<string, string> = {}) {
  return new Request('https://db.example.test/functions/v1/mail', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer synthetic-session',
      ...headers,
    },
    body: JSON.stringify({ action, ...rest }),
  });
}
const activeMembership = [{ id: 'membership' }];
function userResponse(id = user) {
  return Response.json({ id, app_metadata: { tenant_id: tenant } });
}

beforeEach(() => vi.resetModules());
afterEach(() => vi.unstubAllGlobals());

describe('personal CRM mail', () => {
  it('binds encrypted tokens to tenant, mailbox owner and token purpose', async () => {
    const context = `${tenant}/${user}/gmail/${mailbox}/refresh`;
    const token = await encryptCredential(secret, context, 'synthetic-refresh-token');
    expect(token).not.toContain('synthetic-refresh-token');
    expect(await decryptCredential(secret, context, token)).toBe('synthetic-refresh-token');
    await expect(decryptCredential(secret, context.replace(user, other), token)).rejects.toThrow();
    await expect(
      decryptCredential(secret, context.replace('/refresh', '/access'), token)
    ).rejects.toThrow();
  });

  it('matches a real sender or recipient, not a display name or a substring', () => {
    const target = recordRef(ref);
    if (!target) throw new Error('bad fixture');
    const base: ParsedMail = {
      id: '1',
      threadId: '',
      from: mailbox,
      to: '',
      subject: '',
      body: '',
      date: '',
      snippet: '',
      messageId: null,
    };
    expect(
      messageMatches(
        { ...base, to: `Someone <first@example.test>, "Buyer, Ltd." <${address}>` },
        target
      )
    ).toBe(true);
    expect(
      messageMatches({ ...base, to: `"${address}" <someone-else@example.test>` }, target)
    ).toBe(false);
    expect(messageMatches({ ...base, to: `alt-${address}` }, target)).toBe(false);
    expect(searchWindow(target, '2026-12-01T10:00:00.000Z', '2026-12-01T09:00:00.000Z')).toMatch(
      /-in:drafts .* after:/
    );
  });

  it('moves the callback to the first-party page and does not contact Google without a matching signed-in attempt', async () => {
    const fetcher = vi.fn<typeof fetch>(async (input) => {
      const url = new URL(String(input));
      if (url.pathname === '/auth/v1/user') return userResponse(other);
      if (url.pathname === '/rest/v1/memberships') return Response.json(activeMembership);
      if (url.pathname === '/rest/v1/mail_connect_attempts') {
        expect(url.searchParams.get('user_id')).toBe(`eq.${other}`);
        expect(url.searchParams.get('tenant_id')).toBe(`eq.${tenant}`);
        expect(url.searchParams.get('nonce')).toBe(`eq.${nonce}`);
        return Response.json([]);
      }
      throw new Error(`unexpected request: ${url.pathname}`);
    });
    const handler = await runEdge(fetcher);
    const callback = await handler(
      new Request(`https://db.example.test/functions/v1/mail?code=fixture-code&state=${nonce}`)
    );
    const redirect = new URL(callback.headers.get('Location') ?? '');
    expect(redirect.origin + redirect.pathname).toBe('https://app.example.test/settings/mail');
    expect(redirect.search).toBe('');
    expect(fetcher).not.toHaveBeenCalled();
    const finish = await handler(post('finish', { code: 'fixture-code', state: nonce }));
    expect(finish.status).toBe(400);
    expect(await finish.json()).toEqual({ ok: false, code: 'invalid_state' });
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it('requires both Gmail scopes and a refresh token before recording a connection', async () => {
    const fetcher = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      if (url.pathname === '/auth/v1/user') return userResponse();
      if (url.pathname === '/rest/v1/memberships') return Response.json(activeMembership);
      if (url.pathname === '/rest/v1/mail_connect_attempts')
        return Response.json([{ verifier: 'fixture-verifier' }]);
      if (url.href === 'https://oauth2.googleapis.com/token') {
        expect(init?.body?.toString()).toContain('code_verifier=fixture-verifier');
        return Response.json({
          scope: gmailScopes[0],
          access_token: 'fixture-access',
          refresh_token: 'fixture-refresh',
        });
      }
      throw new Error(`unexpected request: ${url.pathname}`);
    });
    const handler = await runEdge(fetcher);
    const result = await handler(post('finish', { code: 'fixture-code', state: nonce }));
    expect(result.status).toBe(400);
    expect(await result.json()).toEqual({ ok: false, code: 'consent_incomplete' });
    expect(fetcher).toHaveBeenCalledTimes(4);
  });

  it('uses the provider-confirmed sender and checked record recipient; journals the send without a shared activity', async () => {
    const encrypted = await encryptCredential(
      secret,
      `${tenant}/${user}/gmail/${mailbox}/access`,
      'fixture-access'
    );
    const requests: string[] = [];
    const fetcher = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      requests.push(url.pathname);
      if (url.pathname === '/auth/v1/user') return userResponse();
      if (url.pathname === '/rest/v1/memberships') return Response.json(activeMembership);
      if (url.pathname === '/rest/v1/email_accounts') {
        expect(url.searchParams.get('user_id')).toBe(`eq.${user}`);
        expect(url.searchParams.get('tenant_id')).toBe(`eq.${tenant}`);
        return Response.json([
          {
            id: accountId,
            address: mailbox,
            user_id: user,
            tenant_id: tenant,
            status: 'connected',
          },
        ]);
      }
      if (url.pathname === '/rest/v1/rpc/mail_record_allowed') {
        const args = JSON.parse(String(init?.body));
        expect(args).toMatchObject({
          p_tenant: tenant,
          p_user: user,
          p_id: recordId,
          p_address: address,
        });
        return Response.json(true);
      }
      if (url.pathname === '/rest/v1/email_credentials') {
        expect(url.searchParams.get('account_id')).toBe(`eq.${accountId}`);
        return Response.json([
          {
            refresh_token: 'gcm1.synthetic',
            access_token: encrypted,
            access_expires_at: '2099-01-01T00:00:00.000Z',
          },
        ]);
      }
      if (url.pathname === '/rest/v1/mail_record_watches') return Response.json([]);
      if (url.pathname.endsWith('/messages/send')) {
        const content = decode(JSON.parse(String(init?.body)).raw);
        expect(content).toContain(`From: ${mailbox}\r\nTo: ${address}\r\n`);
        return Response.json({ id: 'sent-message', threadId: 'provider-thread' });
      }
      if (url.pathname.endsWith('/messages/sent-message'))
        return new Response(null, { status: 404 });
      if (url.pathname === '/rest/v1/mail_record_messages') {
        const [logged] = JSON.parse(String(init?.body));
        expect(logged).toMatchObject({
          tenant_id: tenant,
          user_id: user,
          account_id: accountId,
          lead_id: recordId,
          sender: mailbox,
          recipient: address,
          body: 'Fixture body',
          provider_id: 'sent-message',
        });
        return new Response(null, { status: 204 });
      }
      throw new Error(`unexpected request: ${url.pathname}`);
    });
    const handler = await runEdge(fetcher);
    const result = await handler(
      post('send', {
        ...ref,
        to: 'unused@example.test',
        from: 'unused@example.test',
        subject: 'Fixture',
        body: 'Fixture body',
      })
    );
    expect(await result.json()).toEqual({ ok: true, id: 'sent-message', logged: true });
    expect(requests.filter((p) => p.endsWith('/messages/send'))).toHaveLength(1);
    expect(requests.some((p) => p.includes('activities') || p.includes('activity_log'))).toBe(
      false
    );
  });

  it('does not open provider credentials when the record or live membership is not available', async () => {
    const fetcher = vi.fn<typeof fetch>(async (input) => {
      const url = new URL(String(input));
      if (url.pathname === '/auth/v1/user') return userResponse();
      if (url.pathname === '/rest/v1/memberships') return Response.json(activeMembership);
      if (url.pathname === '/rest/v1/email_accounts') return Response.json([]);
      if (url.pathname === '/rest/v1/rpc/mail_record_allowed') return Response.json(false);
      throw new Error(`unexpected request: ${url.pathname}`);
    });
    const handler = await runEdge(fetcher);
    expect((await handler(post('thread', ref))).status).toBe(403);
    expect(fetcher).toHaveBeenCalledTimes(4);
    expect((await handler(post('sync'))).status).toBe(401);
    expect(fetcher).toHaveBeenCalledTimes(4);
  });
  it('processes a stored watch without opening a record and saves only matching incoming mail', async () => {
    const encrypted = await encryptCredential(
      secret,
      `${tenant}/${user}/gmail/${mailbox}/access`,
      'fixture-access'
    );
    let stored = 0;
    let checkpoint = false;
    const fetcher = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      if (url.pathname === '/rest/v1/mail_connect_attempts')
        return new Response(null, { status: 204 });
      if (url.pathname === '/rest/v1/rpc/mail_claim_watches')
        return Response.json([
          {
            id: 'fixture-watch',
            account_id: accountId,
            tenant_id: tenant,
            user_id: user,
            record_kind: 'lead',
            record_id: recordId,
            address,
            synced_through: '2026-12-01T09:00:00.000Z',
            scan_started_at: null,
            page_token: null,
            lease: 'fixture-lease',
          },
        ]);
      if (url.pathname === '/rest/v1/email_accounts')
        return Response.json([
          {
            id: accountId,
            address: mailbox,
            user_id: user,
            tenant_id: tenant,
            status: 'connected',
          },
        ]);
      if (url.pathname === '/rest/v1/rpc/mail_record_allowed') return Response.json(true);
      if (url.pathname === '/rest/v1/email_credentials')
        return Response.json([
          {
            refresh_token: 'gcm1.synthetic',
            access_token: encrypted,
            access_expires_at: '2099-01-01T00:00:00.000Z',
          },
        ]);
      if (url.pathname === '/gmail/v1/users/me/messages') {
        expect(url.searchParams.get('q')).toContain(`from:"${address}"`);
        return Response.json({
          messages: [{ id: 'matching' }, { id: 'other' }],
          nextPageToken: 'next-gmail-page',
        });
      }
      if (url.pathname.startsWith('/gmail/v1/users/me/messages/')) {
        const id = url.pathname.split('/').at(-1);
        return Response.json({
          id,
          threadId: 'fixture-thread',
          snippet: 'Fixture content',
          internalDate: '1796115600000',
          payload: {
            headers: [
              { name: 'From', value: id === 'matching' ? address : 'unrelated@example.test' },
              { name: 'To', value: mailbox },
              { name: 'Message-ID', value: '<fixture@provider.example>' },
            ],
          },
        });
      }
      if (url.pathname === '/rest/v1/mail_record_messages') {
        const rows = JSON.parse(String(init?.body));
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({
          tenant_id: tenant,
          user_id: user,
          lead_id: recordId,
          sender: address,
          provider_id: 'matching',
        });
        stored += rows.length;
        return new Response(null, { status: 204 });
      }
      if (url.pathname === '/rest/v1/mail_record_watches') {
        expect(url.searchParams.get('lease')).toBe('eq.fixture-lease');
        if (init?.method === 'PATCH') {
          expect(JSON.parse(String(init.body))).toMatchObject({
            page_token: 'next-gmail-page',
            synced_through: '2026-12-01T09:00:00.000Z',
          });
          checkpoint = true;
          return new Response(null, { status: 204 });
        }
        return Response.json([{ id: 'fixture-watch' }]);
      }
      throw new Error(`unexpected request: ${url.pathname}`);
    });
    const handler = await runEdge(fetcher);
    const result = await handler(
      post('sync', {}, { 'X-Mail-Sync-Secret': 'a-synthetic-operator-credential-123456789' })
    );
    expect(await result.json()).toEqual({ ok: true, processed: 1, retrying: 0 });
    expect(stored).toBe(1);
    expect(checkpoint).toBe(true);
  });
  it('requests only the two Gmail scopes and stores provider-confirmed credentials in the member context', async () => {
    let attempt:
      { nonce: string; user_id: string; tenant_id: string; verifier: string } | undefined;
    let committed = false;
    const fetcher = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      if (url.pathname === '/auth/v1/user') return userResponse();
      if (url.pathname === '/rest/v1/memberships') return Response.json(activeMembership);
      if (url.pathname === '/rest/v1/mail_connect_attempts') {
        if (init?.method === 'POST') {
          attempt = JSON.parse(String(init.body));
          expect(attempt).toMatchObject({ user_id: user, tenant_id: tenant });
          return new Response(null, { status: 204 });
        }
        return Response.json([attempt]);
      }
      if (url.href === 'https://oauth2.googleapis.com/token') {
        const request = new URLSearchParams(String(init?.body));
        expect(request.get('code_verifier')).toBe(attempt?.verifier);
        expect(request.get('code')).toBe('fixture-code');
        return Response.json({
          scope: gmailScopes.join(' '),
          access_token: 'fixture-access',
          refresh_token: 'fixture-refresh',
          expires_in: 3600,
        });
      }
      if (url.pathname.endsWith('/profile')) return Response.json({ emailAddress: mailbox });
      if (url.pathname === '/rest/v1/rpc/mail_store_connection') {
        const args = JSON.parse(String(init?.body));
        expect(args).toMatchObject({
          p_tenant: tenant,
          p_user: user,
          p_address: mailbox,
          p_nonce: attempt?.nonce,
        });
        expect(
          await decryptCredential(
            secret,
            `${tenant}/${user}/gmail/${mailbox}/refresh`,
            args.p_refresh
          )
        ).toBe('fixture-refresh');
        expect(
          await decryptCredential(
            secret,
            `${tenant}/${user}/gmail/${mailbox}/access`,
            args.p_access
          )
        ).toBe('fixture-access');
        committed = true;
        return Response.json(null);
      }
      throw new Error(`unexpected request: ${url.pathname}`);
    });
    const handler = await runEdge(fetcher);
    const start = await handler(post('connect'));
    const authorize = new URL((await start.json()).url);
    expect(authorize.origin).toBe('https://accounts.google.com');
    expect(authorize.searchParams.get('scope')?.split(' ')).toEqual(gmailScopes);
    expect(authorize.searchParams.get('state')).toBe(attempt?.nonce);
    expect(authorize.searchParams.get('code_challenge_method')).toBe('S256');
    expect(authorize.searchParams.get('access_type')).toBe('offline');
    const finish = await handler(post('finish', { state: attempt?.nonce, code: 'fixture-code' }));
    expect(await finish.json()).toEqual({ ok: true });
    expect(committed).toBe(true);
  });
});
