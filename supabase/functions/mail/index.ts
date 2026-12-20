import { addressOf, base64UrlEncode, type ParsedMail } from './gmail.ts';
import { gmailProvider, MailError, type ProviderTokens } from './provider.ts';
import {
  callbackPath,
  decryptCredential,
  encryptCredential,
  messageMatches,
  recordColumns,
  recordLinks,
  recordRef,
  searchWindow,
  type RecordKind,
  type RecordRef,
} from './guard.ts';

interface Runtime {
  env: { get(name: string): string | undefined };
  serve(handler: (request: Request) => Promise<Response>): void;
}
const runtime = (globalThis as unknown as { Deno: Runtime }).Deno;
const env = (name: string) => runtime.env.get(name);
const PAGE = 20;
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

interface User {
  id: string;
  tenant: string;
}
interface Account {
  id: string;
  tenant_id: string;
  user_id: string;
  address: string;
  scopes: string[];
  status: string;
}
interface Credentials {
  token_version: string;
  refresh_token: string;
  access_token: string | null;
  access_expires_at: string | null;
}
interface Attempt {
  tenant_id: string;
  user_id: string;
  nonce: string;
  verifier: string;
  expires_at: string;
}
interface Watch {
  id: string;
  account_id: string;
  tenant_id: string;
  user_id: string;
  record_kind: RecordKind;
  record_id: string;
  address: string;
  synced_through: string | null;
  scan_started_at: string | null;
  page_token: string | null;
  lease: string | null;
}
interface Stored {
  id: string;
  provider_id: string;
  mailbox: string;
  thread_id: string;
  internet_id: string | null;
  sender: string;
  recipient: string;
  subject: string;
  snippet: string;
  body: string;
  message_at: string;
}
const now = () => new Date().toISOString();
const future = (ms: number) => new Date(Date.now() + ms).toISOString();
const sameUser = (user: User, account: Account) =>
  account.user_id === user.id && account.tenant_id === user.tenant;
const eq = (value: string) => `eq.${value}`;

function required(name: string): string {
  const value = env(name);
  if (!value) throw new MailError('not_configured', 503);
  return value;
}
function supabaseUrl() {
  return required('SUPABASE_URL').replace(/\/$/, '');
}
function redirectUri() {
  return `${supabaseUrl()}/functions/v1/mail`;
}
function configured() {
  return Boolean(
    env('GOOGLE_CLIENT_ID') && env('GOOGLE_CLIENT_SECRET') && env('MAIL_CREDENTIAL_KEY')
  );
}
function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { ...CORS, 'Cache-Control': 'no-store' } });
}
function error(code: string, status: number) {
  return json({ ok: false, code }, status);
}
function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.slice(0, max) : '';
}
function authenticated(token: string) {
  return { Authorization: `Bearer ${token}` };
}
function fetchWithTimeout(url: RequestInfo | URL, init: RequestInit = {}) {
  return fetch(url, { ...init, signal: AbortSignal.timeout(12_000) });
}

const provider = gmailProvider(
  () => ({
    clientId: required('GOOGLE_CLIENT_ID'),
    clientSecret: required('GOOGLE_CLIENT_SECRET'),
    redirectUri: redirectUri(),
  }),
  fetchWithTimeout
);

async function db<T>(
  table: string,
  query: Record<string, string> = {},
  method = 'GET',
  body?: unknown,
  prefer = 'return=representation'
): Promise<T> {
  const key = env('MAIL_SERVICE_KEY') ?? required('SUPABASE_SERVICE_ROLE_KEY');
  const response = await fetchWithTimeout(
    `${supabaseUrl()}/rest/v1/${table}?${new URLSearchParams(query)}`,
    {
      method,
      headers: {
        ...authenticated(key),
        apikey: key,
        'Content-Type': 'application/json',
        Prefer: prefer,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }
  );
  if (!response.ok) throw new MailError('db_error');
  if (response.status === 204 || prefer.includes('return=minimal')) return undefined as T;
  return (await response.json()) as T;
}
function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  return db(`rpc/${name}`, {}, 'POST', args);
}

async function active(user: User): Promise<boolean> {
  const result = await db<Array<{ id: string }>>('memberships', {
    select: 'id,tenants!inner(status)',
    user_id: eq(user.id),
    tenant_id: eq(user.tenant),
    status: 'eq.active',
    'tenants.status': 'eq.active',
    limit: '1',
  });
  return result.length > 0;
}
/**
 * The tenant claim out of the access token itself.
 *
 * `/auth/v1/user` answers with the stored user record, and the custom access token hook writes
 * the tenant into the JWT only, so `app_metadata.tenant_id` on that record is empty. Reading
 * the claim from the token is what the database does (`auth.jwt()`), and without it every
 * signed-in request came back 401 and the mail screen said the request failed.
 */
function claimTenant(token: string): string | null {
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const claims = JSON.parse(atob(padded)) as { app_metadata?: { tenant_id?: unknown } };
    const tenant = claims.app_metadata?.tenant_id;
    return typeof tenant === 'string' && tenant !== '' ? tenant : null;
  } catch {
    return null;
  }
}

async function signedIn(request: Request): Promise<User | null> {
  const auth = request.headers.get('Authorization');
  if (!auth?.startsWith('Bearer ')) return null;
  const token = auth.slice('Bearer '.length);
  const apikey = env('SUPABASE_ANON_KEY') ?? required('SUPABASE_PUBLISHABLE_KEY');
  const response = await fetchWithTimeout(`${supabaseUrl()}/auth/v1/user`, {
    headers: { Authorization: auth, apikey },
  });
  if (!response.ok) return null;
  const data = (await response.json()) as { id?: string; app_metadata?: { tenant_id?: string } };
  const tenant = data.app_metadata?.tenant_id ?? claimTenant(token);
  if (!data.id || !tenant) return null;
  const user = { id: data.id, tenant };
  return (await active(user)) ? user : null;
}

function boundary(user: User) {
  return { tenant_id: eq(user.tenant), user_id: eq(user.id) };
}
async function accountFor(user: User): Promise<Account | null> {
  return (
    (
      await db<Account[]>('email_accounts', {
        ...boundary(user),
        provider: eq(provider.id),
        limit: '1',
      })
    )[0] ?? null
  );
}
async function credentialsFor(account: Account): Promise<Credentials | null> {
  return (
    (await db<Credentials[]>('email_credentials', { account_id: eq(account.id), limit: '1' }))[0] ??
    null
  );
}
function context(account: Account, purpose: 'refresh' | 'access') {
  return `${account.tenant_id}/${account.user_id}/${provider.id}/${account.address}/${purpose}`;
}
function credentialKey() {
  return required('MAIL_CREDENTIAL_KEY');
}
function expiry(tokens: ProviderTokens) {
  return tokens.expires_in ? future(tokens.expires_in * 1000) : null;
}

async function dropConnection(account: Account, version: string) {
  return await rpc<boolean>('mail_drop_connection', {
    p_tenant: account.tenant_id,
    p_user: account.user_id,
    p_account: account.id,
    p_version: version,
  });
}
async function accessToken(account: Account): Promise<string> {
  const credentials = await credentialsFor(account);
  if (!credentials?.refresh_token.startsWith('gcm1.')) throw new MailError('needs_reconnect', 409);
  const secret = credentialKey();
  let refresh: string;
  try {
    if (
      credentials.access_token &&
      Date.parse(credentials.access_expires_at ?? '') > Date.now() + 60_000
    ) {
      return await decryptCredential(secret, context(account, 'access'), credentials.access_token);
    }
    refresh = await decryptCredential(
      secret,
      context(account, 'refresh'),
      credentials.refresh_token
    );
  } catch {
    throw new MailError('needs_reconnect', 409);
  }
  const tokens = await provider.refresh(refresh);
  if (!tokens.access_token) {
    if (tokens.error === 'invalid_grant') {
      await dropConnection(account, credentials.token_version);
      throw new MailError('needs_reconnect', 409);
    }
    throw new MailError('google_error');
  }
  const updated = await db<Array<unknown>>(
    'email_credentials',
    {
      account_id: eq(account.id),
      token_version: eq(credentials.token_version),
      select: 'account_id',
    },
    'PATCH',
    {
      access_token: await encryptCredential(
        secret,
        context(account, 'access'),
        tokens.access_token
      ),
      access_expires_at: expiry(tokens),
      ...(tokens.refresh_token ? { token_version: crypto.randomUUID() } : {}),
      refresh_token: tokens.refresh_token
        ? await encryptCredential(secret, context(account, 'refresh'), tokens.refresh_token)
        : credentials.refresh_token,
    }
  );
  if (updated.length === 0) throw new MailError('needs_reconnect', 409);
  return tokens.access_token;
}

async function connect(user: User) {
  if (!configured()) throw new MailError('not_configured', 503);
  const nonce = crypto.randomUUID();
  const verifier = base64UrlEncode(crypto.getRandomValues(new Uint8Array(32)));
  await db(
    'mail_connect_attempts',
    { on_conflict: 'tenant_id,user_id' },
    'POST',
    {
      tenant_id: user.tenant,
      user_id: user.id,
      nonce,
      verifier,
      expires_at: future(10 * 60_000),
    },
    'resolution=merge-duplicates,return=minimal'
  );
  return json({ ok: true, url: await provider.authorize(nonce, verifier) });
}
function callback(request: Request) {
  const search = new URL(request.url).searchParams;
  const dest = new URL(callbackPath(), env('APP_URL') ?? 'https://rawafed-crm.web.app');
  // Do not exchange here: the first-party app must prove it still has the CRM
  // session that started this attempt. Fragments are not sent to the web host.
  const result = new URLSearchParams();
  if (search.has('error')) result.set('mail_error', 'denied');
  else {
    result.set('mail_code', text(search.get('code'), 4096));
    result.set('mail_state', text(search.get('state'), 36));
  }
  dest.hash = result.toString();
  return new Response(null, {
    status: 302,
    headers: {
      Location: dest.toString(),
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
    },
  });
}
async function finishConnection(user: User, input: Record<string, unknown>) {
  const nonce = text(input.state, 37);
  const code = text(input.code, 4096);
  if (!code || !/^[a-f\d-]{36}$/.test(nonce)) throw new MailError('invalid_state', 400);
  const attempt = (
    await db<Attempt[]>('mail_connect_attempts', {
      ...boundary(user),
      nonce: eq(nonce),
      expires_at: `gt.${now()}`,
      limit: '1',
    })
  )[0];
  if (!attempt) throw new MailError('invalid_state', 400);
  const tokens = await provider.exchange(code, attempt.verifier);
  const scopes = (tokens.scope ?? '').split(/\s+/);
  if (
    !tokens.access_token ||
    !tokens.refresh_token ||
    !provider.scopes.every((scope) => scopes.includes(scope))
  ) {
    throw new MailError('consent_incomplete', 400);
  }
  const address = await provider.profile(tokens.access_token);
  if (!address) throw new MailError('bad_response', 502);
  const encryption = {
    id: '',
    tenant_id: user.tenant,
    user_id: user.id,
    address,
    status: 'connected',
    scopes,
  };
  await rpc('mail_store_connection', {
    p_tenant: user.tenant,
    p_user: user.id,
    p_address: address,
    p_scopes: scopes,
    p_nonce: nonce,
    p_refresh: await encryptCredential(
      credentialKey(),
      context(encryption, 'refresh'),
      tokens.refresh_token
    ),
    p_access: await encryptCredential(
      credentialKey(),
      context(encryption, 'access'),
      tokens.access_token
    ),
    p_expiry: expiry(tokens),
  });
  return json({ ok: true });
}

async function disconnect(user: User) {
  await db('mail_connect_attempts', boundary(user), 'DELETE', undefined, 'return=minimal');
  const account = await accountFor(user);
  if (!account) return json({ ok: true });
  const credentials = await credentialsFor(account);
  if (!credentials) return json({ ok: true });
  if (!(await dropConnection(account, credentials.token_version))) throw new MailError('db_error');
  try {
    const refresh = credentials.refresh_token.startsWith('gcm1.')
      ? await decryptCredential(
          credentialKey(),
          context(account, 'refresh'),
          credentials.refresh_token
        )
      : credentials.refresh_token;
    return json({ ok: true, providerRevoked: await provider.revoke(refresh) });
  } catch {
    return json({ ok: true, providerRevoked: false });
  }
}

function scoped(user: User, ref: RecordRef) {
  const cols = recordColumns(ref);
  return {
    ...boundary(user),
    record_id: eq(cols.record_id),
    record_kind: eq(cols.record_kind),
    address: eq(cols.address),
  };
}
async function recordAllowed(user: User, ref: RecordRef) {
  return await rpc<boolean>('mail_record_allowed', {
    p_tenant: user.tenant,
    p_user: user.id,
    p_kind: ref.kind,
    p_id: ref.id,
    p_address: ref.address,
  });
}
async function store(account: Account, ref: RecordRef, messages: ParsedMail[]) {
  if (messages.length === 0) return;
  await db(
    'mail_record_messages',
    { on_conflict: 'account_id,mailbox,record_kind,record_id,address,provider_id' },
    'POST',
    messages.map((msg) => ({
      tenant_id: account.tenant_id,
      user_id: account.user_id,
      account_id: account.id,
      ...recordLinks(ref),
      mailbox: account.address,
      provider_id: msg.id,
      thread_id: msg.threadId,
      internet_id: msg.messageId,
      sender: msg.from.slice(0, 512),
      recipient: msg.to.slice(0, 1024),
      subject: msg.subject.slice(0, 1000),
      snippet: msg.snippet.slice(0, 1000),
      body: msg.body.slice(0, 20_000),
      message_at: msg.date,
    })),
    'resolution=merge-duplicates,return=minimal'
  );
}
async function registerWatch(account: Account, ref: RecordRef) {
  return (
    await db<Watch[]>(
      'mail_record_watches',
      { on_conflict: 'account_id,record_kind,record_id,address' },
      'POST',
      {
        tenant_id: account.tenant_id,
        user_id: account.user_id,
        account_id: account.id,
        ...recordLinks(ref),
      },
      'resolution=ignore-duplicates,return=representation'
    )
  )[0];
}

async function loadProviderPage(
  token: string,
  ref: RecordRef,
  started: string,
  through: string | null,
  pageToken: string | null
) {
  const page = await provider.list(token, searchWindow(ref, started, through), pageToken);
  const rows = await Promise.all(page.ids.map((id) => provider.message(token, id)));
  return {
    messages: rows.filter((row): row is ParsedMail => row !== null && messageMatches(row, ref)),
    next: page.next,
  };
}
async function syncWatch(watch: Watch, account: Account) {
  const user = { id: watch.user_id, tenant: watch.tenant_id };
  const ref = { kind: watch.record_kind, id: watch.record_id, address: watch.address };
  if (!sameUser(user, account) || watch.account_id !== account.id || account.status !== 'connected')
    return;
  const filter = {
    id: eq(watch.id),
    ...boundary(user),
    lease: watch.lease ? eq(watch.lease) : 'is.null',
  };
  if (!(await recordAllowed(user, ref))) {
    await db('mail_record_watches', filter, 'DELETE', undefined, 'return=minimal');
    return;
  }
  const started = watch.scan_started_at ?? now();
  const token = await accessToken(account);
  let batch: Awaited<ReturnType<typeof loadProviderPage>>;
  try {
    batch = await loadProviderPage(token, ref, started, watch.synced_through, watch.page_token);
  } catch (e) {
    // A stale page token can expire. Retry the same checkpoint from page one;
    // content already written is deduplicated, so a retry cannot add duplicates.
    if (watch.page_token && e instanceof MailError && e.code === 'google_bad_request') {
      await db(
        'mail_record_watches',
        filter,
        'PATCH',
        { page_token: null, scan_started_at: null, next_sync_at: future(5 * 60_000) },
        'return=minimal'
      );
    }
    throw e;
  }
  const stillCurrent =
    (await db<Array<{ id: string }>>('mail_record_watches', { ...filter, select: 'id' })).length >
    0;
  if (!stillCurrent || !(await recordAllowed(user, ref))) return;
  await store(account, ref, batch.messages);
  await db(
    'mail_record_watches',
    filter,
    'PATCH',
    {
      page_token: batch.next,
      scan_started_at: batch.next ? started : null,
      synced_through: batch.next ? watch.synced_through : started,
      lease: null,
      next_sync_at: batch.next ? now() : future(5 * 60_000),
    },
    'return=minimal'
  );
}
async function runSync() {
  await db(
    'mail_connect_attempts',
    { expires_at: `lt.${now()}` },
    'DELETE',
    undefined,
    'return=minimal'
  );
  const watches = await rpc<Watch[]>('mail_claim_watches', {});
  const results = await Promise.allSettled(
    watches.map(async (watch) => {
      const account = await accountFor({ id: watch.user_id, tenant: watch.tenant_id });
      if (account) await syncWatch(watch, account);
    })
  );
  return json({
    ok: true,
    processed: results.filter((result) => result.status === 'fulfilled').length,
    retrying: results.filter((result) => result.status === 'rejected').length,
  });
}

function readCursor(value: unknown): { at: string; id: string } | null {
  if (typeof value !== 'string') return null;
  const [at, id, extra] = value.split('|');
  if (
    !at ||
    !id ||
    extra ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(at) ||
    !Number.isFinite(Date.parse(at)) ||
    !/^[a-f\d-]{36}$/.test(id)
  )
    throw new MailError('bad_request', 400);
  return { at, id };
}
async function thread(
  user: User,
  account: Account | null,
  ref: RecordRef,
  input: Record<string, unknown>
) {
  const cursor = readCursor(input.cursor);
  let delayed = false;
  if (!cursor && account?.status === 'connected' && configured()) {
    const watch = await registerWatch(account, ref);
    if (watch) {
      try {
        await syncWatch(watch, account);
      } catch {
        delayed = true;
      }
    }
  }
  const rows = await db<Stored[]>('mail_record_messages', {
    ...scoped(user, ref),
    order: 'message_at.desc,id.desc',
    limit: String(PAGE + 1),
    ...(cursor
      ? { or: `(message_at.lt.${cursor.at},and(message_at.eq.${cursor.at},id.lt.${cursor.id}))` }
      : {}),
  });
  const page = rows.slice(0, PAGE);
  const last = page.at(-1);
  return json({
    ok: true,
    messages: page.map((row) => ({
      id: row.id,
      from: row.sender,
      to: row.recipient,
      subject: row.subject,
      date: row.message_at,
      body: row.body,
      snippet: row.snippet,
      mailbox: row.mailbox,
      canReply: Boolean(row.thread_id && row.internet_id),
      direction: addressOf(row.sender) === row.mailbox ? 'outbound' : 'inbound',
    })),
    delayed,
    nextCursor:
      rows.length > PAGE && last ? `${new Date(last.message_at).toISOString()}|${last.id}` : null,
  });
}

async function send(
  user: User,
  account: Account | null,
  ref: RecordRef,
  input: Record<string, unknown>
) {
  if (account?.status !== 'connected') throw new MailError('not_connected', 409);
  const subject = text(input.subject, 200).trim();
  const body = text(input.body, 20_000);
  const replyId = text(input.replyId, 37);
  if ((!subject && !replyId) || !body.trim()) throw new MailError('bad_request', 400);
  let reply: Stored | undefined;
  if (replyId) {
    if (!/^[a-f\d-]{36}$/.test(replyId)) throw new MailError('bad_request', 400);
    reply = (
      await db<Stored[]>('mail_record_messages', {
        ...scoped(user, ref),
        id: eq(replyId),
        mailbox: eq(account.address),
        limit: '1',
      })
    )[0];
    if (!reply?.internet_id || !reply.thread_id) throw new MailError('bad_request', 400);
  }
  const token = await accessToken(account);
  if (!(await recordAllowed(user, ref))) throw new MailError('unauthorized', 403);
  const threadHeader = reply?.internet_id ?? '';
  if (reply && !/^<[^<>\s]+>$/.test(threadHeader)) throw new MailError('bad_request', 400);
  await registerWatch(account, ref);
  let sent: { id?: string; threadId?: string };
  try {
    sent = await provider.send(token, {
      to: ref.address,
      from: account.address,
      subject: reply?.subject ?? subject,
      body,
      inReplyTo: threadHeader,
      references: threadHeader,
      threadId: reply?.thread_id,
    });
  } catch (e) {
    if (e instanceof MailError && e.code === 'needs_reconnect') throw e;
    // Provider or transport failures may follow an accepted send. Never auto-retry.
    throw new MailError('send_uncertain', 502);
  }
  if (!sent.id) throw new MailError('send_uncertain', 502);
  let logged = false;
  try {
    const message = await provider.message(token, sent.id).catch(() => null);
    await store(account, ref, [
      message ?? {
        id: sent.id,
        threadId: sent.threadId ?? '',
        from: account.address,
        to: ref.address,
        subject: reply?.subject ?? subject,
        date: now(),
        snippet: '',
        body,
        messageId: null,
      },
    ]);
    logged = true;
  } catch {
    /* A scheduled watch can recover the sent copy. Do not invite a second send. */
  }
  return json({ ok: true, id: sent.id, logged });
}

// An operator-only route for a scheduler using a separate random secret. No ordinary
// authenticated request can start background jobs on behalf of another person's mail.
function syncAuthorized(value: string, secret: string): boolean {
  if (secret.length < 32 || value.length !== secret.length) return false;
  let mismatch = 0;
  for (let i = 0; i < secret.length; i += 1) mismatch |= secret.charCodeAt(i) ^ value.charCodeAt(i);
  return mismatch === 0;
}

runtime.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (request.method === 'GET') return callback(request);
  if (request.method !== 'POST') return error('bad_request', 405);
  try {
    const input: unknown = await request.json().catch(() => null);
    if (!input || typeof input !== 'object' || Array.isArray(input))
      return error('bad_request', 400);
    // The object check above rules out non-record payloads.
    const body = input as Record<string, unknown>;
    if (body.action === 'sync') {
      return syncAuthorized(
        request.headers.get('X-Mail-Sync-Secret') ?? '',
        env('MAIL_SYNC_SECRET') ?? ''
      ) && configured()
        ? await runSync()
        : error('unauthorized', 401);
    }
    const user = await signedIn(request);
    if (!user) return error('unauthorized', 401);
    if (body.action === 'connect') return await connect(user);
    if (body.action === 'finish') return await finishConnection(user, body);
    if (body.action === 'disconnect') return await disconnect(user);
    const account = await accountFor(user);
    if (body.action === 'status') {
      const credentials = account?.status === 'connected' ? await credentialsFor(account) : null;
      const connected = configured() && Boolean(credentials?.refresh_token.startsWith('gcm1.'));
      return json({
        ok: true,
        configured: configured(),
        connected,
        address: connected ? account?.address : null,
      });
    }
    if (body.action !== 'thread' && body.action !== 'send') return error('bad_request', 400);
    const ref = recordRef(body);
    if (!ref) return error('bad_request', 400);
    if (!(await recordAllowed(user, ref))) return error('unauthorized', 403);
    return body.action === 'thread'
      ? await thread(user, account, ref, body)
      : await send(user, account, ref, body);
  } catch (e) {
    return e instanceof MailError ? error(e.code, e.status) : error('network', 502);
  }
});
