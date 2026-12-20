/**
 * اعتماد إرسال التقارير — the platform's sending account, written from the console.
 *
 * Who may call it: only a platform admin. The check is `is_platform_admin()` called with the
 * caller's own JWT, so the answer comes from the same authority the console already trusts.
 *
 * What it does with the credential: encrypts it with AES-GCM under `REPORT_CREDENTIAL_KEY` (a
 * function secret, never in the database, never in the bundle) and stores the ciphertext in
 * `platform_report_mail`, a table with RLS on and no policy at all. The value goes in and never
 * comes out: every read returns `{ connected, provider, senderEmail, updatedAt }` and nothing
 * else. There is no endpoint here that returns a stored secret, so a compromised client cannot
 * ask for one.
 */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const CREDENTIAL_KEY = Deno.env.get('REPORT_CREDENTIAL_KEY') ?? '';
const PROVIDERS = new Set(['gmail_smtp', 'gmail_oauth', 'api_key']);
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

function encodeUtf8(value: string): Uint8Array {
  return new TextEncoder().encode(value);
}

function base64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function cipherKey(secret: string): Promise<CryptoKey> {
  const digest = await crypto.subtle.digest('SHA-256', encodeUtf8(secret));
  return crypto.subtle.importKey('raw', digest, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

/** `gcm1.<iv>.<ciphertext>`, the same shape the mail function already uses. */
async function encryptCredential(secret: string, context: string, value: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: encodeUtf8(context) },
    await cipherKey(secret),
    encodeUtf8(value)
  );
  return `gcm1.${base64Url(iv)}.${base64Url(new Uint8Array(sealed))}`;
}

const CONTEXT = 'platform-report-mail';

async function callerIsPlatformAdmin(request: Request): Promise<boolean> {
  const authorization = request.headers.get('Authorization') ?? '';
  if (!authorization.toLowerCase().startsWith('bearer ')) return false;
  const asCaller = createClient(SUPABASE_URL, SERVICE_ROLE, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  });
  const { data, error } = await asCaller.rpc('is_platform_admin');
  if (error) return false;
  return data === true;
}

function serviceClient() {
  return createClient(SUPABASE_URL, SERVICE_ROLE, { auth: { persistSession: false } });
}

async function status() {
  const { data, error } = await serviceClient()
    .from('platform_report_mail')
    .select('provider,sender_email,connected_at,updated_at')
    .maybeSingle();
  if (error) throw error;
  return {
    connected: Boolean(data?.connected_at),
    provider: data?.provider ?? null,
    senderEmail: data?.sender_email ?? null,
    updatedAt: data?.updated_at ?? null,
  };
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (!(await callerIsPlatformAdmin(request))) {
    return json({ error: 'not_platform_admin' }, 403);
  }

  try {
    const body = request.method === 'GET' ? {} : await request.json().catch(() => ({}));
    const action = (body as { action?: string }).action ?? 'status';

    if (action === 'status') {
      return json(await status());
    }

    if (action === 'clear') {
      const { error } = await serviceClient()
        .from('platform_report_mail')
        .update({ ciphertext: null, connected_at: null })
        .eq('id', true);
      if (error) throw error;
      return json(await status());
    }

    if (action === 'set') {
      const { provider, senderEmail, secret } = body as {
        provider?: string;
        senderEmail?: string;
        secret?: string;
      };
      if (!provider || !PROVIDERS.has(provider)) return json({ error: 'bad_provider' }, 400);
      if (!senderEmail || !EMAIL.test(senderEmail.trim())) {
        return json({ error: 'bad_sender' }, 400);
      }
      if (!secret || secret.trim().length < 8) return json({ error: 'bad_secret' }, 400);
      if (CREDENTIAL_KEY.length < 32) return json({ error: 'missing_credential_key' }, 500);

      const ciphertext = await encryptCredential(
        CREDENTIAL_KEY,
        `${CONTEXT}:${provider}:${senderEmail.trim().toLowerCase()}`,
        secret.trim()
      );

      const { error } = await serviceClient()
        .from('platform_report_mail')
        .upsert(
          {
            id: true,
            provider,
            sender_email: senderEmail.trim().toLowerCase(),
            ciphertext,
            connected_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'id' }
        );
      if (error) throw error;
      return json(await status());
    }

    return json({ error: 'unknown_action' }, 400);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return json({ error: message }, 500);
  }
});
