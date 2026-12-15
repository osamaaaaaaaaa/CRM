/**
 * The one place that knows how to talk to a model provider.
 *
 * The edge function imports it, and `src/features/ai/provider.test.ts` exercises
 * it against mocked responses, so every request shape and every response reader
 * is covered without spending money on a real call.
 *
 * Nothing here reads environment variables: the caller passes the key and the
 * model in. That keeps the module a pure function of its arguments and makes it
 * testable outside Deno.
 *
 * Model names live here and nowhere else. `AI_MODEL` overrides them at runtime.
 */

export type ProviderId = 'gemini' | 'openai' | 'anthropic';

export interface ProviderInput {
  model: string;
  apiKey: string;
  system: string;
  user: string;
  /** JSON Schema the model must answer with. */
  schema: Record<string, unknown>;
}

export interface ProviderRequest {
  url: string;
  headers: Record<string, string>;
  body: unknown;
}

export interface ProviderConfig {
  /**
   * The model used when `AI_MODEL` is not set. `null` means this provider has no
   * pinned default on purpose: model ids move fast, so the operator names one
   * instead of the code guessing.
   */
  defaultModel: string | null;
  /** Environment variable names that may hold this provider's key, in order. */
  keyEnv: string[];
  buildRequest: (input: ProviderInput) => ProviderRequest;
  /** Pulls the answer text out of a provider response body. */
  readText: (body: unknown) => string | null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function joinTextBlocks(blocks: unknown): string | null {
  if (!Array.isArray(blocks)) return null;
  const parts: string[] = [];
  for (const block of blocks) {
    const item = asRecord(block);
    if (!item) continue;
    if (item.type === 'text' && typeof item.text === 'string') parts.push(item.text);
  }
  return parts.length > 0 ? parts.join('') : null;
}

/**
 * Gemini, through the Interactions API: `POST /v1beta/interactions` with the key
 * in `x-goog-api-key`, the answer in `steps[type=model_output].content[type=text]`.
 */
const gemini: ProviderConfig = {
  defaultModel: 'gemini-3.5-flash-lite',
  keyEnv: ['GEMINI_API_KEY', 'AI_API_KEY'],
  buildRequest: ({ model, apiKey, system, user, schema }) => ({
    url: 'https://generativelanguage.googleapis.com/v1beta/interactions',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
      'Api-Revision': '2026-05-20',
    },
    body: {
      model,
      system_instruction: system,
      input: user,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema,
      },
    },
  }),
  readText: (body) => {
    const root = asRecord(body);
    if (!root) return null;
    if (typeof root.output_text === 'string' && root.output_text.trim() !== '') {
      return root.output_text;
    }
    if (!Array.isArray(root.steps)) return null;
    const texts: string[] = [];
    for (const step of root.steps) {
      const item = asRecord(step);
      if (!item || item.type !== 'model_output') continue;
      const text = joinTextBlocks(item.content);
      if (text) texts.push(text);
    }
    return texts.length > 0 ? texts.join('') : null;
  },
};

const openai: ProviderConfig = {
  defaultModel: null,
  keyEnv: ['OPENAI_API_KEY', 'AI_API_KEY'],
  buildRequest: ({ model, apiKey, system, user }) => ({
    url: 'https://api.openai.com/v1/chat/completions',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: {
      model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
      response_format: { type: 'json_object' },
    },
  }),
  readText: (body) => {
    const root = asRecord(body);
    const choices = root?.choices;
    if (!Array.isArray(choices) || choices.length === 0) return null;
    const first = asRecord(choices[0]);
    const message = asRecord(first?.message);
    return typeof message?.content === 'string' ? message.content : null;
  },
};

const anthropic: ProviderConfig = {
  defaultModel: null,
  keyEnv: ['ANTHROPIC_API_KEY', 'AI_API_KEY'],
  buildRequest: ({ model, apiKey, system, user }) => ({
    url: 'https://api.anthropic.com/v1/messages',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: {
      model,
      max_tokens: 1400,
      system,
      messages: [{ role: 'user', content: user }],
    },
  }),
  readText: (body) => {
    const root = asRecord(body);
    return joinTextBlocks(root?.content);
  },
};

export const PROVIDERS: Record<ProviderId, ProviderConfig> = { gemini, openai, anthropic };

export const DEFAULT_PROVIDER: ProviderId = 'gemini';

export function resolveProvider(value: string | undefined | null): ProviderId {
  const name = (value ?? '').trim().toLowerCase();
  if (name in PROVIDERS) return name as ProviderId;
  return DEFAULT_PROVIDER;
}

/** `AI_MODEL` wins; otherwise the provider's pinned default; otherwise an error. */
export function resolveModel(provider: ProviderId, override: string | undefined | null): string {
  const model = (override ?? '').trim();
  if (model !== '') return model;
  const fallback = PROVIDERS[provider].defaultModel;
  if (fallback) return fallback;
  throw new Error(
    `No default model for provider "${provider}". Set the AI_MODEL secret to the model id you want.`
  );
}

/** First key found among the provider's environment names. */
export function readApiKey(
  provider: ProviderId,
  getEnv: (name: string) => string | undefined
): string | null {
  for (const name of PROVIDERS[provider].keyEnv) {
    const value = getEnv(name);
    if (typeof value === 'string' && value.trim() !== '') return value.trim();
  }
  return null;
}

/**
 * Models sometimes wrap JSON in prose or a code fence even when asked not to.
 * This walks to the first balanced `{...}` and parses it, returning null when
 * there is no object to find.
 */
export function extractJsonObject(text: string): Record<string, unknown> | null {
  const trimmed = text.trim();
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const direct = tryParse(unfenced);
  if (direct) return direct;

  const start = unfenced.indexOf('{');
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < unfenced.length; i += 1) {
    const char = unfenced[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === '{') depth += 1;
    else if (char === '}') {
      depth -= 1;
      if (depth === 0) return tryParse(unfenced.slice(start, i + 1));
    }
  }
  return null;
}

function tryParse(text: string): Record<string, unknown> | null {
  try {
    return asRecord(JSON.parse(text));
  } catch {
    return null;
  }
}
