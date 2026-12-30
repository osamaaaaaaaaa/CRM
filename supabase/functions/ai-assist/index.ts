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
async function signedInUserId(request: Request): Promise<string | null> {
  const authorization = request.headers.get('Authorization') ?? '';
  const token = authorization.toLowerCase().startsWith('bearer ')
    ? authorization.slice(7).trim()
    : '';
  if (token === '') return null;

  const baseUrl = env('SUPABASE_URL');
  const publicKey = env('SUPABASE_ANON_KEY') ?? env('SUPABASE_PUBLISHABLE_KEY');
  if (!baseUrl || !publicKey) return null;

  try {
    const response = await fetch(`${baseUrl}/auth/v1/user`, {
      headers: { apikey: publicKey, Authorization: `Bearer ${token}` },
    });
    if (!response.ok) return null;
    const user = (await response.json()) as { id?: unknown };
    return typeof user.id === 'string' && user.id !== '' ? user.id : null;
  } catch {
    return null;
  }
}

/**
 * Membership, role, subscription and hourly rate limit, decided by the
 * database (`ai_assist_authorize`) under the caller's own JWT. A signed-in
 * account with no tenant must not burn the platform's provider quota.
 * Returns 'ok' or a refusal code.
 */
async function authorizeAiCall(request: Request): Promise<string> {
  const authorization = request.headers.get('Authorization') ?? '';
  const baseUrl = env('SUPABASE_URL');
  const publicKey = env('SUPABASE_ANON_KEY') ?? env('SUPABASE_PUBLISHABLE_KEY');
  if (!baseUrl || !publicKey || authorization === '') return 'unauthorized';
  try {
    const response = await fetch(`${baseUrl}/rest/v1/rpc/ai_assist_authorize`, {
      method: 'POST',
      headers: {
        apikey: publicKey,
        Authorization: authorization,
        'Content-Type': 'application/json',
      },
      body: '{}',
    });
    if (!response.ok) return 'unauthorized';
    const code = (await response.json()) as unknown;
    return typeof code === 'string' ? code : 'unauthorized';
  } catch {
    return 'unauthorized';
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

// ---------------------------------------------------------------------------
// Call recording: Egyptian-Arabic transcription and the sales reading of it.
//
// The rep records the call on his own phone and uploads the file; the browser
// sends it here as base64 and this function is the only place the audio meets
// the model. Nothing here touches the database: the caller owns the row under
// its own row-level security, so a signed-in user of this project is the only
// thing this can be used for.
// ---------------------------------------------------------------------------

const MAX_AUDIO_BASE64_CHARS = 16_000_000; // about 12 MB of audio
const AUDIO_MIME_TYPES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/ogg',
  'audio/webm',
  'audio/3gpp',
  'audio/aac',
]);

/** Audio needs a model that takes audio input; try these in order. */
function audioModels(configured: string | undefined, model: string): string[] {
  const list = [(configured ?? '').trim(), model, 'gemini-2.5-flash', 'gemini-2.0-flash'].filter(
    (name) => name !== ''
  );
  return [...new Set(list)];
}

interface AudioClip {
  base64: string;
  mimeType: string;
}

interface SpeakerStats {
  repWords: number | null;
  customerWords: number | null;
  talkRatio: number | null;
  repQuestions: number | null;
}

const REP_LABELS = [
  'المندوب',
  'مندوب',
  'مندوب المبيعات',
  'الموظف',
  'البائع',
  'rep',
  'agent',
  'sales',
];
const CUSTOMER_LABELS = ['العميل', 'العميلة', 'المشتري', 'الزبون', 'customer', 'client', 'buyer'];

function normalizeLabel(raw: string): string {
  return raw
    .replace(/[[\]*_]/g, '')
    .trim()
    .toLowerCase();
}

function wordsIn(text: string): number {
  return text.split(/\s+/).filter((word) => word !== '').length;
}

function countQuestions(text: string): number {
  return (text.match(/[?؟]/g) ?? []).length;
}

/**
 * Talk ratio, questions asked and the rep's share of the words, but only when
 * the transcript actually labels who is speaking. Without labels this returns
 * nulls instead of a number that means nothing.
 */
function speakerStats(transcript: string): SpeakerStats {
  const lines = transcript.split(/\r?\n/);
  let repWords = 0;
  let customerWords = 0;
  let repQuestions = 0;
  let labelled = 0;

  for (const line of lines) {
    const match = line.match(/^\s*(?:\[[^\]]*\]\s*)?([^:：]{1,24})[:：]\s*(.+)$/);
    if (!match) continue;
    const label = normalizeLabel(match[1]);
    const body = match[2];
    const isRep = REP_LABELS.some((candidate) => label === candidate.toLowerCase());
    const isCustomer = CUSTOMER_LABELS.some((candidate) => label === candidate.toLowerCase());
    if (!isRep && !isCustomer) continue;
    labelled += 1;
    if (isRep) {
      repWords += wordsIn(body);
      repQuestions += countQuestions(body);
    } else {
      customerWords += wordsIn(body);
    }
  }

  if (labelled === 0 || repWords + customerWords === 0) {
    return { repWords: null, customerWords: null, talkRatio: null, repQuestions: null };
  }

  return {
    repWords,
    customerWords,
    talkRatio: Math.round((repWords / (repWords + customerWords)) * 1000) / 1000,
    repQuestions,
  };
}

const TRANSCRIBE_SYSTEM = [
  'أنت مُفرِّغ صوتي دقيق للمكالمات البيعية في مصر.',
  'اكتب الكلام زي ما اتقال بالحرف باللهجة المصرية العامية، من غير تلخيص ومن غير شرح ومن غير ترجمة.',
  'لو الكلام مش مفهوم اكتب [غير واضح] بدل ما تخمّن.',
  'لو فيه صوتين مختلفين واضحين، ابدأ كل مداخلة بسطر جديد: «المندوب:» لصاحب المكالمة و«العميل:» للطرف التاني.',
  'لو صوت واحد بس أو مش قادر تفرّق الأصوات، اكتب النص من غير أي تسميات.',
  'ممنوع تحط طوابع زمنية أو تعليقات أو ملاحظات في الآخر.',
].join('\n');

const TRANSCRIBE_INSTRUCTION = 'فرّغ المكالمة اللي في الملف الصوتي. رجّع النص بس، مفيش أي كلام تاني.';

const CALL_ANALYSIS_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    objections: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          text: { type: 'string' },
          status: { type: 'string', enum: ['answered', 'open'] },
        },
        required: ['text', 'status'],
      },
    },
    next_step: { type: 'string' },
    next_step_due: { type: 'string' },
    tone: { type: 'string', enum: ['متحمس', 'متردد', 'رافض', 'محايد'] },
    intent_score: { type: 'integer' },
    tone_reason: { type: 'string' },
  },
  required: ['summary', 'objections', 'next_step', 'next_step_due', 'tone', 'intent_score'],
};

const CALL_ANALYSIS_SYSTEM = [
  'أنت محلل مبيعات بتقرا نص مكالمة بيعية باللهجة المصرية.',
  'اللي بتكتبه قراءة من النص، مش حقيقة مؤكدة، وبيتقال كده للمستخدم.',
  'summary: ملخص قصير من سطرين بالكتابة المصرية البسيطة.',
  'objections: كل اعتراض قاله العميل، وstatus = "answered" لو المندوب رد عليه في المكالمة، أو "open" لو سابه.',
  'next_step: الخطوة الجاية اللي اتفقوا عليها، بصيغة مهمة قصيرة.',
  'next_step_due: تاريخها بصيغة YYYY-MM-DD. لو مفيش تاريخ متفق عليه، سيبها نص فاضي.',
  'tone: مزاج العميل في المكالمة، واحدة بس من: متحمس / متردد / رافض / محايد.',
  'intent_score: نية الشراء من 0 لـ 100 بناء على كلام العميل نفسه.',
  'tone_reason: جملة واحدة تشرح سبب اختيار المزاج والدرجة.',
  'لو النص قصير أو مش فيه كلام بيعي كفاية، متخترعش أرقام: خلي intent_score قريب من 50 واكتب في tone_reason إن البيانات قليلة.',
].join('\n');

async function callGeminiAudio(model: string, apiKey: string, clip: AudioClip): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const body = {
    system_instruction: { parts: [{ text: TRANSCRIBE_SYSTEM }] },
    contents: [
      {
        role: 'user',
        parts: [
          { inline_data: { mime_type: clip.mimeType, data: clip.base64 } },
          { text: TRANSCRIBE_INSTRUCTION },
        ],
      },
    ],
    generation_config: { temperature: 0, max_output_tokens: 8192 },
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 110_000);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const raw = await response.text();
    if (!response.ok) {
      throw new Error(`gemini audio responded ${response.status}: ${raw.slice(0, 300)}`);
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error('gemini audio returned a body that is not JSON');
    }
    const root = parsed as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const parts = root.candidates?.[0]?.content?.parts ?? [];
    const text = parts
      .map((part) => part.text ?? '')
      .join('')
      .trim();
    if (text === '') throw new Error('gemini audio returned no text');
    return text;
  } finally {
    clearTimeout(timer);
  }
}

async function transcribeClip(
  clip: AudioClip,
  apiKey: string,
  model: string
): Promise<{ text: string; model: string }> {
  let lastError: Error = new Error('transcription failed');
  for (const candidate of audioModels(env('AI_AUDIO_MODEL'), model)) {
    try {
      const text = await callGeminiAudio(candidate, apiKey, clip);
      return { text, model: candidate };
    } catch (error) {
      lastError = error instanceof Error ? error : new Error('transcription failed');
      const retryable = /responded (404|400)/.test(lastError.message);
      if (!retryable) throw lastError;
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
  if ((await signedInUserId(request)) === null) {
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

  // Every paid provider call passes the database gate first.
  const authorizationCode = await authorizeAiCall(request);
  if (authorizationCode !== 'ok') {
    const status = authorizationCode === 'rate_limited' ? 429 : 403;
    return fail(authorizationCode, 'AI assist is not available for this account.', status);
  }

  if (apiKey === null) {
    return json({ ok: false, code: 'not_configured', provider }, 200);
  }

  if (action === 'transcribe') {
    const rawAudio = typeof body.audioBase64 === 'string' ? body.audioBase64 : '';
    const mimeType = (typeof body.mimeType === 'string' ? body.mimeType : '').trim().toLowerCase();
    if (rawAudio === '') {
      return fail('bad_request', 'The audio file is required.', 400);
    }
    if (rawAudio.length > MAX_AUDIO_BASE64_CHARS) {
      return fail('too_large', 'The audio file is larger than the limit.', 413);
    }
    if (!AUDIO_MIME_TYPES.has(mimeType)) {
      return fail('bad_request', 'Unsupported audio type.', 415);
    }
    if (provider !== 'gemini') {
      return fail('not_supported', 'Audio transcription needs the Gemini provider.', 400);
    }
    try {
      const result = await transcribeClip({ base64: rawAudio, mimeType }, apiKey, model);
      return json({
        ok: true,
        provider,
        model: result.model,
        data: { transcript: result.text, speakers: speakerStats(result.text) },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'provider failed';
      const timedOut = message.toLowerCase().includes('abort');
      return fail(timedOut ? 'timeout' : 'provider_error', message, 502);
    }
  }

  if (action === 'analyze_call') {
    const transcript = typeof body.transcript === 'string' ? body.transcript.trim() : '';
    if (transcript.length < 20) {
      return fail('bad_request', 'A longer transcript is required.', 400);
    }
    const context = typeof body.context === 'string' ? body.context.trim().slice(0, 600) : '';
    const user = [
      context === '' ? '' : `سياق السجل: ${context}`,
      'نص المكالمة:',
      transcript.slice(0, MAX_CONVERSATION_CHARS),
    ]
      .filter((part) => part !== '')
      .join('\n\n');

    let analysisText: string;
    try {
      analysisText = await callProvider(provider, model, apiKey, {
        system: CALL_ANALYSIS_SYSTEM,
        user,
        schema: CALL_ANALYSIS_SCHEMA,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'provider failed';
      const timedOut = message.toLowerCase().includes('abort');
      return fail(timedOut ? 'timeout' : 'provider_error', message, 502);
    }

    const data = extractJsonObject(analysisText);
    if (!data) {
      return fail('bad_response', 'The model did not return JSON.', 502);
    }
    const stats = speakerStats(transcript);
    return json({
      ok: true,
      provider,
      model,
      data: { ...data, speakers: stats },
    });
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
