/**
 * `mail` — the server half of email inside the CRM.
 *
 * The app is a public static bundle, so the Google OAuth client secret can never
 * be in it. This function owns the secret, does the code exchange, and keeps the
 * refresh token in `public.email_credentials`, a table no signed-in browser can
 * read (see supabase/migrations/20261215220000_email_accounts.sql). The browser
 * only ever holds its own Supabase session token.
 *
 * Routes
 *   GET  ?code=…&state=…            the OAuth callback Google redirects to
 *   POST { action: 'connect' }      { url } to send the browser to Google
 *   POST { action: 'status' }       { configured, connected, address }
 *   POST { action: 'thread', address }   { messages }
 *   POST { action: 'send', to, subject, body, threadId?, inReplyTo?, references? }
 *   POST { action: 'disconnect' }
 *
 * Secrets
 *   GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET   the OAuth client (required)
 *   APP_URL                                  where the callback returns to
 *   MAIL_STATE_SECRET                        optional HMAC key for the OAuth state
 *   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY  provided by the platform
 */

import {
  base64UrlEncode,
  buildMimeMessage,
  buildSearchQuery,
  encodeUtf8,
  normalizeEmail,
  parseMessage,
  type ParsedMail,
} from './gmail.ts';

// `Deno` is not in the app's TypeScript or ESLint scope, so it is reached through
// globalThis instead of a bare global, the same way the ai-assist function does.
interface DenoRuntime {
  env: { get(name: string): string | undefined };
  serve(handler: (request: Request) => Promise<Response>): void;
}

const runtime = (globalThis as unknown as { Deno: DenoRuntime }).Deno;

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

/** Read and send, and nothing else: no labels, no drafts, no settings, no delete. */
const SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
];

const GOOGLE_AUTHORIZE = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN = 'https://oauth2.googleapis.com/token';
const GOOGLE_USERINFO = 'https://www.googleapis.com/oauth2/v3/userinfo';
const GOOGLE_REVOKE = 'https://oauth2.googleapis.com/revoke';
const GMAIL_API = 'https://gmail.googleapis.com/gmail/v1/users/me';

const MAX_MESSAGES = 8;
const STATE_TTL_MS = 15 * 60_000;
const GOOGLE_TIMEOUT_MS = 20_000;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

function fail(code: string, message: string, status: number): Response {
  return json({ ok: false, code, message }, status);
}

function env(name: string): string | undefined {
  try {
    return runtime.env.get(name);
  } catch {
    return undefined;
  }
}

class MailError extends Error {
  readonly code: string;

  constructor(code: string, message = code) {
    super(message);
    this.code = code;
  }
}

/* ------------------------------------------------------------------ google */

interface TokenResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  error?: string;
  error_description?: string;
}

async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GOOGLE_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function clientId(): string {
  const value = env('GOOGLE_CLIENT_ID');
  if (!value) throw new MailError('not_configured');
  return value;
}

function clientSecret(): string {
  const value = env('GOOGLE_CLIENT_SECRET');
  if (!value) throw new MailError('not_configured');
  return value;
}

function redirectUri(): string {
  const base = env('SUPABASE_URL');
  if (!base) throw new MailError('not_configured');
  return `${base.replace(/\/$/, '')}/functions/v1/mail`;
}

function appUrl(): string {
  return (env('APP_URL') ?? 'https://rawafed-crm.web.app').replace(/\/$/, '');
}

async function postForm(url: string, form: Record<string, string>): Promise<TokenResponse> {
  const response = await fetchWithTimeout(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(form).toString(),
  });
  const text = await response.text();
  try {
    return JSON.parse(text) as TokenResponse;
  } catch {
    throw new MailError('google_error', text.slice(0, 200));
  }
}

function exchangeCode(code: string): Promise<TokenResponse> {
  return postForm(GOOGLE_TOKEN, {
    code,
    client_id: clientId(),
    client_secret: clientSecret(),
    redirect_uri: redirectUri(),
    grant_type: 'authorization_code',
  });
}

function refreshAccessToken(refreshToken: string): Promise<TokenResponse> {
  return postForm(GOOGLE_TOKEN, {
    refresh_token: refreshToken,
    client_id: clientId(),
    client_secret: clientSecret(),
    grant_type: 'refresh_token',
  });
}

async function profileEmail(accessToken: string): Promise<string | null> {
  const response = await fetchWithTimeout(GOOGLE_USERINFO, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) return null;
  const profile = (await response.json()) as { email?: unknown };
  return typeof profile.email === 'string' ? normalizeEmail(profile.email) : null;
}

/* -------------------------------------------------------------------- state */

interface StatePayload {
  /** the user the token belongs to */
  u: string;
  /** the tenant it was connected from */
  t: string;
  /** expiry, ms since epoch */
  e: number;
  /** the app path to return to */
  r: string;
}

async function hmac(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encodeUtf8(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', key, encodeUtf8(message));
  return base64UrlEncode(new Uint8Array(signature));
}

function stateSecret(): string {
  return env('MAIL_STATE_SECRET') ?? clientSecret();
}

async function signState(payload: StatePayload): Promise<string> {
  const body = base64UrlEncode(encodeUtf8(JSON.stringify(payload)));
  return `${body}.${await hmac(stateSecret(), body)}`;
}

async function readState(state: string): Promise<StatePayload | null> {
  const [body, signature] = state.split('.');
  if (!body || !signature) return null;
  const expected = await hmac(stateSecret(), body);
  if (expected.length !== signature.length) return null;
  let mismatch = 0;
  for (let i = 0; i < expected.length; i += 1) {
    mismatch |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  }
  if (mismatch !== 0) return null;
  try {
    const payload = JSON.parse(new TextDecoder().decode(decodeStateBody(body))) as StatePayload;
    if (typeof payload.u !== 'string' || typeof payload.t !== 'string') return null;
    if (typeof payload.e !== 'number' || payload.e < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

function decodeStateBody(body: string): Uint8Array {
  const normalised = body.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalised + '='.repeat((4 - (normalised.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/* ----------------------------------------------------------------------- db */

interface AccountRow {
  id: string;
  tenant_id: string;
  user_id: string;
  address: string;
  scopes: string[];
  status: string;
}

interface CredentialsRow {
  account_id: string;
  refresh_token: string;
  access_token: string | null;
  access_expires_at: string | null;
}

function supabaseUrl(): string {
  const value = env('SUPABASE_URL');
  if (!value) throw new MailError('not_configured');
  return value.replace(/\/$/, '');
}

function serviceKey(): string {
  const value = env('MAIL_SERVICE_KEY') ?? env('SUPABASE_SERVICE_ROLE_KEY');
  if (!value) throw new MailError('not_configured');
  return value;
}

async function db(path: string, init: RequestInit = {}): Promise<Response> {
  const key = serviceKey();
  return fetchWithTimeout(`${supabaseUrl()}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...((init.headers as Record<string, string> | undefined) ?? {}),
    },
  });
}

async function findAccount(userId: string): Promise<AccountRow | null> {
  const response = await db(
    `email_accounts?user_id=eq.${encodeURIComponent(userId)}&provider=eq.gmail&select=id,tenant_id,user_id,address,scopes,status`
  );
  if (!response.ok) throw new MailError('db_error', `read account ${response.status}`);
  const rows = (await response.json()) as AccountRow[];
  return rows[0] ?? null;
}

async function findCredentials(accountId: string): Promise<CredentialsRow | null> {
  const response = await db(
    `email_credentials?account_id=eq.${encodeURIComponent(accountId)}&select=account_id,refresh_token,access_token,access_expires_at`
  );
  if (!response.ok) throw new MailError('db_error', `read credentials ${response.status}`);
  const rows = (await response.json()) as CredentialsRow[];
  return rows[0] ?? null;
}

async function saveAccount(
  userId: string,
  tenantId: string,
  address: string,
  scopes: string[]
): Promise<AccountRow> {
  const response = await db('email_accounts?on_conflict=user_id,provider', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
    body: JSON.stringify([
      {
        user_id: userId,
        tenant_id: tenantId,
        provider: 'gmail',
        address,
        scopes,
        status: 'connected',
        connected_at: new Date().toISOString(),
      },
    ]),
  });
  if (!response.ok) throw new MailError('db_error', `save account ${response.status}`);
  const rows = (await response.json()) as AccountRow[];
  const row = rows[0];
  if (!row) throw new MailError('db_error', 'save account returned no row');
  return row;
}

async function saveCredentials(
  accountId: string,
  tokens: TokenResponse,
  refresh: string
): Promise<void> {
  const expiresAt =
    typeof tokens.expires_in === 'number'
      ? new Date(Date.now() + tokens.expires_in * 1000).toISOString()
      : null;
  const response = await db('email_credentials?on_conflict=account_id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify([
      {
        account_id: accountId,
        refresh_token: refresh,
        access_token: tokens.access_token ?? null,
        access_expires_at: expiresAt,
      },
    ]),
  });
  if (!response.ok) throw new MailError('db_error', `save credentials ${response.status}`);
}

async function touchAccount(accountId: string): Promise<void> {
  await db(`email_accounts?id=eq.${encodeURIComponent(accountId)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ last_used_at: new Date().toISOString() }),
  });
}

async function markRevoked(accountId: string): Promise<void> {
  await db(`email_accounts?id=eq.${encodeURIComponent(accountId)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ status: 'revoked' }),
  });
}

async function deleteCredentials(accountId: string): Promise<void> {
  await db(`email_credentials?account_id=eq.${encodeURIComponent(accountId)}`, {
    method: 'DELETE',
    headers: { Prefer: 'return=minimal' },
  });
}

/**
 * A usable access token, refreshed when it is close to expiring. Google can also
 * retire a refresh token (the user revoked access, or a testing-mode consent
 * screen expired after seven days); that comes back as `invalid_grant`, and the
 * only honest answer then is "reconnect", not a silent retry.
 */
async function accessTokenFor(account: AccountRow): Promise<string> {
  const credentials = await findCredentials(account.id);
  if (!credentials) throw new MailError('not_connected');

  const expiresAt = credentials.access_expires_at
    ? Date.parse(credentials.access_expires_at)
    : Number.NaN;
  if (credentials.access_token && expiresAt > Date.now() + 60_000) {
    return credentials.access_token;
  }

  const refreshed = await refreshAccessToken(credentials.refresh_token);
  if (!refreshed.access_token) {
    if (refreshed.error === 'invalid_grant') {
      await markRevoked(account.id);
      await deleteCredentials(account.id);
      throw new MailError('needs_reconnect');
    }
    throw new MailError(
      'google_error',
      refreshed.error_description ?? refreshed.error ?? 'refresh'
    );
  }
  await saveCredentials(account.id, refreshed, credentials.refresh_token);
  return refreshed.access_token;
}

/* ------------------------------------------------------------------- routes */

interface SignedInUser {
  id: string;
  tenantId: string;
}

async function signedInUser(request: Request): Promise<SignedInUser | null> {
  const authorization = request.headers.get('Authorization') ?? '';
  const token = authorization.toLowerCase().startsWith('bearer ')
    ? authorization.slice(7).trim()
    : '';
  if (token === '') return null;

  const baseUrl = env('SUPABASE_URL');
  const publicKey = env('SUPABASE_ANON_KEY') ?? env('SUPABASE_PUBLISHABLE_KEY');
  if (!baseUrl || !publicKey) return null;

  try {
    const response = await fetchWithTimeout(`${baseUrl.replace(/\/$/, '')}/auth/v1/user`, {
      headers: { apikey: publicKey, Authorization: `Bearer ${token}` },
    });
    if (!response.ok) return null;
    const user = (await response.json()) as {
      id?: unknown;
      app_metadata?: { tenant_id?: unknown };
    };
    const id = typeof user.id === 'string' ? user.id : '';
    const tenantId =
      typeof user.app_metadata?.tenant_id === 'string' ? user.app_metadata.tenant_id : '';
    if (id === '' || tenantId === '') return null;
    return { id, tenantId };
  } catch {
    return null;
  }
}

function readString(value: unknown, max = 4000): string {
  return typeof value === 'string' ? value.slice(0, max) : '';
}

function returnPathOf(value: unknown): string {
  const path = readString(value, 200);
  if (path.startsWith('/') && !path.startsWith('//')) return path;
  return '/settings';
}

async function connectUrl(user: SignedInUser, returnPath: string): Promise<string> {
  const state = await signState({
    u: user.id,
    t: user.tenantId,
    e: Date.now() + STATE_TTL_MS,
    r: returnPath,
  });
  const params = new URLSearchParams({
    client_id: clientId(),
    redirect_uri: redirectUri(),
    response_type: 'code',
    scope: SCOPES.join(' '),
    access_type: 'offline',
    // Without this Google only returns a refresh token on the very first grant.
    prompt: 'consent',
    include_granted_scopes: 'true',
    state,
  });
  return `${GOOGLE_AUTHORIZE}?${params.toString()}`;
}

async function handleCallback(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const code = url.searchParams.get('code') ?? '';
  const state = await readState(url.searchParams.get('state') ?? '');
  const target = state ? `${appUrl()}${state.r}` : appUrl();
  const joiner = target.includes('?') ? '&' : '?';

  const denied = url.searchParams.get('error');
  if (denied) {
    return Response.redirect(`${target}${joiner}mail=denied`, 302);
  }
  if (!state || code === '') {
    return Response.redirect(`${target}${joiner}mail=state`, 302);
  }

  try {
    const tokens = await exchangeCode(code);
    if (!tokens.access_token) {
      return Response.redirect(`${target}${joiner}mail=error`, 302);
    }
    const address = await profileEmail(tokens.access_token);
    if (!address) {
      return Response.redirect(`${target}${joiner}mail=no_address`, 302);
    }
    const granted = (tokens.scope ?? SCOPES.join(' ')).split(' ').filter((s) => s !== '');
    const account = await saveAccount(state.u, state.t, address, granted);
    // Google returns a refresh token on this flow because `prompt=consent` and
    // `access_type=offline` are set. If it did not, the connection would die at
    // the first expiry, so it is stored only when it is real.
    if (tokens.refresh_token) {
      await saveCredentials(account.id, tokens, tokens.refresh_token);
    }
    return Response.redirect(`${target}${joiner}mail=connected`, 302);
  } catch (error) {
    const code = error instanceof MailError ? error.code : 'google_error';
    return Response.redirect(`${target}${joiner}mail=${encodeURIComponent(code)}`, 302);
  }
}

async function handleThread(user: SignedInUser, body: Record<string, unknown>): Promise<Response> {
  const address = normalizeEmail(readString(body.address, 320));
  if (!address) return fail('bad_request', 'A customer address is required.', 400);

  const account = await findAccount(user.id);
  if (!account || account.status !== 'connected')
    return fail('not_connected', 'Connect Gmail first.', 409);

  const token = await accessTokenFor(account);
  const query = buildSearchQuery(address);
  const listResponse = await fetchWithTimeout(
    `${GMAIL_API}/messages?maxResults=${MAX_MESSAGES}&q=${encodeURIComponent(query)}`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (listResponse.status === 401) throw new MailError('needs_reconnect');
  if (!listResponse.ok) throw new MailError('google_error', `list ${listResponse.status}`);

  const list = (await listResponse.json()) as { messages?: Array<{ id?: string }> };
  const ids = (list.messages ?? [])
    .map((m) => m.id)
    .filter((id): id is string => typeof id === 'string' && id !== '')
    .slice(0, MAX_MESSAGES);

  const messages = await Promise.all(
    ids.map(async (id) => {
      const response = await fetchWithTimeout(`${GMAIL_API}/messages/${id}?format=full`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) return null;
      return parseMessage((await response.json()) as Parameters<typeof parseMessage>[0]);
    })
  );

  const parsed = messages
    .filter((m): m is ParsedMail => m !== null)
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));

  await touchAccount(account.id);
  return json({ ok: true, address, mailbox: account.address, messages: parsed });
}

async function handleSend(user: SignedInUser, body: Record<string, unknown>): Promise<Response> {
  const to = normalizeEmail(readString(body.to, 320));
  const subject = readString(body.subject, 200).trim();
  const text = readString(body.body, 20000);
  if (!to) return fail('bad_request', 'A recipient address is required.', 400);
  if (subject === '') return fail('bad_request', 'A subject is required.', 400);
  if (text.trim() === '') return fail('bad_request', 'A message body is required.', 400);

  const account = await findAccount(user.id);
  if (!account || account.status !== 'connected')
    return fail('not_connected', 'Connect Gmail first.', 409);

  const token = await accessTokenFor(account);
  const raw = buildMimeMessage({
    to,
    subject,
    body: text,
    inReplyTo: readString(body.inReplyTo, 998) || null,
    references: readString(body.references, 998) || null,
  });

  const response = await fetchWithTimeout(`${GMAIL_API}/messages/send`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      raw: base64UrlEncode(encodeUtf8(raw)),
      ...(readString(body.threadId, 100) ? { threadId: readString(body.threadId, 100) } : {}),
    }),
  });
  if (response.status === 401) throw new MailError('needs_reconnect');
  if (!response.ok) {
    const detail = await response.text();
    return fail('google_error', `send ${response.status}: ${detail.slice(0, 200)}`, 502);
  }

  const sent = (await response.json()) as { id?: string; threadId?: string };
  await touchAccount(account.id);
  return json({
    ok: true,
    id: sent.id ?? '',
    threadId: sent.threadId ?? '',
    from: account.address,
  });
}

async function handleDisconnect(user: SignedInUser): Promise<Response> {
  const account = await findAccount(user.id);
  if (!account) return json({ ok: true, disconnected: true });

  const credentials = await findCredentials(account.id);
  if (credentials) {
    try {
      await fetchWithTimeout(
        `${GOOGLE_REVOKE}?token=${encodeURIComponent(credentials.refresh_token)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        }
      );
    } catch {
      // Revoking at Google is best effort; the local delete below is what stops
      // the CRM from reading or sending, and it always runs.
    }
  }
  await deleteCredentials(account.id);
  await markRevoked(account.id);
  return json({ ok: true, disconnected: true });
}

runtime.serve(async (request: Request): Promise<Response> => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  try {
    if (request.method === 'GET') {
      return await handleCallback(request);
    }
    if (request.method !== 'POST') {
      return fail('bad_request', 'POST only', 405);
    }

    const user = await signedInUser(request);
    if (!user) return fail('unauthorized', 'Sign in again.', 401);

    let body: Record<string, unknown>;
    try {
      const parsed = (await request.json()) as unknown;
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        return fail('bad_request', 'Body must be an object.', 400);
      }
      body = parsed as Record<string, unknown>;
    } catch {
      return fail('bad_request', 'Body must be JSON.', 400);
    }

    const action = readString(body.action, 40);

    if (action === 'status') {
      const configured = Boolean(env('GOOGLE_CLIENT_ID') && env('GOOGLE_CLIENT_SECRET'));
      let account: AccountRow | null = null;
      if (configured) {
        try {
          account = await findAccount(user.id);
        } catch {
          account = null;
        }
      }
      return json({
        ok: true,
        configured,
        connected: account?.status === 'connected',
        address: account?.status === 'connected' ? account.address : null,
        scopes: account?.scopes ?? [],
      });
    }

    if (action === 'connect') {
      if (!env('GOOGLE_CLIENT_ID') || !env('GOOGLE_CLIENT_SECRET')) {
        return fail('not_configured', 'The Google client is not set on the function.', 503);
      }
      return json({
        ok: true,
        url: await connectUrl(user, returnPathOf(body.returnPath)),
        scopes: SCOPES,
      });
    }

    if (action === 'thread') return await handleThread(user, body);
    if (action === 'send') return await handleSend(user, body);
    if (action === 'disconnect') return await handleDisconnect(user);

    return fail('bad_request', 'Unknown action.', 400);
  } catch (error) {
    if (error instanceof MailError) {
      const status = error.code === 'not_configured' ? 503 : 502;
      return fail(error.code, error.message, status);
    }
    const message = error instanceof Error ? error.message : 'unexpected';
    return fail('google_error', message, 502);
  }
});
