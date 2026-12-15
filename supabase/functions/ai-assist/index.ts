/**
 * `ai-assist` — the only place the model provider is called from.
 *
 * The browser bundle is a public static file, so the provider key lives in this
 * function's secrets (`GEMINI_API_KEY`, or `OPENAI_API_KEY` / `ANTHROPIC_API_KEY`)
 * and never in `src/` or in a `VITE_` variable.
 *
 * Request:  POST { action: 'status' | 'summarize' | 'followup' | 'extract', ... }
 * Response: { ok: true, data } or { ok: false, code, message? }
 *
 * The function does no database work: the browser sends the record it already
 * has under its own row-level security, and this function only turns it into a
 * prompt. The caller's JWT is verified against the project's auth endpoint, so
 * the function cannot be used as an open proxy.
 */

import {
  PROVIDERS,
  extractJsonObject,
  readApiKey,
  resolveModel,
  resolveProvider,
  type ProviderId,
} from './provider.ts';
import { MAX_CONVERSATION_CHARS, buildPrompt, sanitizeRecord, type AiAction } from './prompts.ts';

// `Deno` is not in the app's TypeScript or ESLint scope, so it is reached
// through globalThis instead of a bare global.
interface DenoRuntime {
  env: { get(name: string): string | undefined };
  serve(handler: (request: Request) => Promise<Response>): void;
}

const runtime = (globalThis as unknown as { Deno: DenoRuntime }).Deno;

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const PROVIDER_TIMEOUT_MS = 45_000;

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

/** True when the bearer token belongs to a real signed-in user of this project. */
async function isSignedIn(request: Request): Promise<boolean> {
  const authorization = request.headers.get('Authorization') ?? '';
  const token = authorization.toLowerCase().startsWith('bearer ')
    ? authorization.slice(7).trim()
    : '';
  if (token === '') return false;

  const baseUrl = env('SUPABASE_URL');
  const publicKey = env('SUPABASE_ANON_KEY') ?? env('SUPABASE_PUBLISHABLE_KEY');
  if (!baseUrl || !publicKey) return false;

  try {
    const response = await fetch(`${baseUrl}/auth/v1/user`, {
      headers: { apikey: publicKey, Authorization: `Bearer ${token}` },
    });
    if (!response.ok) return false;
    const user = (await response.json()) as { id?: unknown };
    return typeof user.id === 'string' && user.id !== '';
  } catch {
    return false;
  }
}

async function callProviderOnce(
  provider: ProviderId,
  model: string,
  apiKey: string,
  prompt: { system: string; user: string; schema: Record<string, unknown> }
): Promise<string> {
  const config = PROVIDERS[provider];
  const request = config.buildRequest({
    model,
    apiKey,
    system: prompt.system,
    user: `${prompt.user}\n\nشكل الرد المطلوب (JSON):\n${JSON.stringify(prompt.schema)}`,
    schema: prompt.schema,
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROVIDER_TIMEOUT_MS);
  try {
    const response = await fetch(request.url, {
      method: 'POST',
      headers: request.headers,
      body: JSON.stringify(request.body),
      signal: controller.signal,
    });
    const raw = await response.text();
    if (!response.ok) {
      throw new Error(`${provider} responded ${response.status}: ${raw.slice(0, 300)}`);
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error(`${provider} returned a body that is not JSON`);
    }
    const text = config.readText(parsed);
    if (!text || text.trim() === '') {
      throw new Error(`${provider} returned no text`);
    }
    return text;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Free-tier capacity on the Interactions API answers 429/503 in short spikes.
 * Retry those a couple of times with a small backoff before giving up; anything
 * else (bad model, bad key, bad request) fails straight away.
 */
async function callProvider(
  provider: ProviderId,
  model: string,
  apiKey: string,
  prompt: { system: string; user: string; schema: Record<string, unknown> }
): Promise<string> {
  let lastError: Error = new Error('provider failed');
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      return await callProviderOnce(provider, model, apiKey, prompt);
    } catch (error) {
      lastError = error instanceof Error ? error : new Error('provider failed');
      const transient = /responded (429|5\d\d)/.test(lastError.message);
      if (!transient || attempt === 3) throw lastError;
      await new Promise((resolve) => setTimeout(resolve, attempt * 1500));
    }
  }
  throw lastError;
}

runtime.serve(async (request: Request): Promise<Response> => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }
  if (request.method !== 'POST') {
    return fail('bad_request', 'POST only', 405);
  }
  if (!(await isSignedIn(request))) {
    return fail('unauthorized', 'Sign in again.', 401);
  }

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

  const provider = resolveProvider(env('AI_PROVIDER'));
  let model: string;
  try {
    model = resolveModel(provider, env('AI_MODEL'));
  } catch (error) {
    return json({
      ok: true,
      configured: false,
      provider,
      reason: error instanceof Error ? error.message : 'missing model',
    });
  }

  const apiKey = readApiKey(provider, env);
  const action = typeof body.action === 'string' ? body.action : '';

  if (action === 'status') {
    return json({ ok: true, configured: apiKey !== null, provider, model });
  }

  if (apiKey === null) {
    return json({ ok: false, code: 'not_configured', provider }, 200);
  }

  if (action !== 'summarize' && action !== 'followup' && action !== 'extract') {
    return fail('bad_request', 'Unknown action.', 400);
  }

  let prompt;
  if (action === 'extract') {
    const conversation = typeof body.conversation === 'string' ? body.conversation.trim() : '';
    if (conversation.length < 20) {
      return fail('bad_request', 'Paste a longer conversation.', 400);
    }
    prompt = buildPrompt(action as AiAction, null, conversation.slice(0, MAX_CONVERSATION_CHARS));
  } else {
    const record = sanitizeRecord(body.record);
    if (!record) {
      return fail('bad_request', 'A lead or deal record is required.', 400);
    }
    prompt = buildPrompt(action as AiAction, record, '');
  }

  let text: string;
  try {
    text = await callProvider(provider, model, apiKey, prompt);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'provider failed';
    const timedOut = message.toLowerCase().includes('abort');
    return fail(timedOut ? 'timeout' : 'provider_error', message, 502);
  }

  const data = extractJsonObject(text);
  if (!data) {
    return fail('bad_response', 'The model did not return JSON.', 502);
  }

  return json({ ok: true, provider, model, data });
});
