import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PROVIDER,
  PROVIDERS,
  extractJsonObject,
  readApiKey,
  resolveModel,
  resolveProvider,
} from '../../../supabase/functions/ai-assist/provider';
import { sanitizeRecord } from '../../../supabase/functions/ai-assist/prompts';

const SCHEMA = { type: 'object', properties: { summary: { type: 'string' } } };

describe('provider registry', () => {
  it('defaults to Gemini', () => {
    expect(DEFAULT_PROVIDER).toBe('gemini');
    expect(resolveProvider(undefined)).toBe('gemini');
    expect(resolveProvider('  ')).toBe('gemini');
  });

  it('reads a provider name case-insensitively', () => {
    expect(resolveProvider('OpenAI')).toBe('openai');
    expect(resolveProvider('anthropic')).toBe('anthropic');
  });

  it('falls back to the default for an unknown name', () => {
    expect(resolveProvider('some-new-vendor')).toBe('gemini');
  });
});

describe('model resolution', () => {
  it('uses the pinned Gemini default when AI_MODEL is unset', () => {
    expect(resolveModel('gemini', undefined)).toBe(PROVIDERS.gemini.defaultModel);
  });

  it('lets AI_MODEL win', () => {
    expect(resolveModel('gemini', 'gemini-3.8-flash')).toBe('gemini-3.8-flash');
  });

  it('refuses to guess a model for a provider with no pinned default', () => {
    expect(() => resolveModel('openai', undefined)).toThrow(/AI_MODEL/);
    expect(resolveModel('openai', 'a-model')).toBe('a-model');
  });
});

describe('api key lookup', () => {
  it('takes the first non-empty key of the provider', () => {
    const env = (values: Record<string, string>) => (name: string) => values[name];
    expect(readApiKey('gemini', env({ GEMINI_API_KEY: 'g-1' }))).toBe('g-1');
    expect(readApiKey('gemini', env({ AI_API_KEY: 'shared' }))).toBe('shared');
    expect(readApiKey('gemini', env({ GEMINI_API_KEY: '  ' }))).toBeNull();
    expect(readApiKey('gemini', env({}))).toBeNull();
  });
});

describe('Gemini request', () => {
  it('posts the interaction with the key in a header, never the body', () => {
    const request = PROVIDERS.gemini.buildRequest({
      model: 'gemini-4-hydrogen',
      apiKey: 'secret-key',
      system: 'system text',
      user: 'user text',
      schema: SCHEMA,
    });

    expect(request.url).toBe('https://generativelanguage.googleapis.com/v1beta/interactions');
    expect(request.headers['x-goog-api-key']).toBe('secret-key');
    expect(JSON.stringify(request.body)).not.toContain('secret-key');

    const body = request.body as Record<string, unknown>;
    expect(body.model).toBe('gemini-4-hydrogen');
    expect(body.system_instruction).toBe('system text');
    expect(body.input).toBe('user text');
    expect(body.response_format).toEqual({
      type: 'text',
      mime_type: 'application/json',
      schema: SCHEMA,
    });
  });

  it('reads the answer out of the model_output step', () => {
    const body = {
      object: 'interaction',
      status: 'completed',
      steps: [
        { type: 'user_input', content: [{ type: 'text', text: 'question' }] },
        { type: 'model_output', content: [{ type: 'text', text: '{"summary":"ok"}' }] },
      ],
    };
    expect(PROVIDERS.gemini.readText(body)).toBe('{"summary":"ok"}');
  });

  it('joins several text blocks of the answer', () => {
    const body = {
      steps: [
        {
          type: 'model_output',
          content: [
            { type: 'text', text: '{"a":' },
            { type: 'text', text: '1}' },
          ],
        },
      ],
    };
    expect(PROVIDERS.gemini.readText(body)).toBe('{"a":1}');
  });

  it('returns null when the response carries no text', () => {
    expect(PROVIDERS.gemini.readText({ steps: [] })).toBeNull();
    expect(
      PROVIDERS.gemini.readText({ steps: [{ type: 'model_output', content: [] }] })
    ).toBeNull();
    expect(PROVIDERS.gemini.readText('nonsense')).toBeNull();
    expect(PROVIDERS.gemini.readText(null)).toBeNull();
  });
});

describe('OpenAI and Anthropic adapters', () => {
  it('sends OpenAI the bearer token and reads the first choice', () => {
    const request = PROVIDERS.openai.buildRequest({
      model: 'some-model',
      apiKey: 'k',
      system: 's',
      user: 'u',
      schema: SCHEMA,
    });
    expect(request.url).toBe('https://api.openai.com/v1/chat/completions');
    expect(request.headers.Authorization).toBe('Bearer k');
    const body = request.body as { messages: Array<{ role: string; content: string }> };
    expect(body.messages[0]).toEqual({ role: 'system', content: 's' });
    expect(PROVIDERS.openai.readText({ choices: [{ message: { content: '{"x":1}' } }] })).toBe(
      '{"x":1}'
    );
    expect(PROVIDERS.openai.readText({ choices: [] })).toBeNull();
  });

  it('sends Anthropic its version header and reads the content blocks', () => {
    const request = PROVIDERS.anthropic.buildRequest({
      model: 'some-model',
      apiKey: 'k',
      system: 's',
      user: 'u',
      schema: SCHEMA,
    });
    expect(request.url).toBe('https://api.anthropic.com/v1/messages');
    expect(request.headers['anthropic-version']).toBeTruthy();
    expect(request.headers['x-api-key']).toBe('k');
    expect(PROVIDERS.anthropic.readText({ content: [{ type: 'text', text: '{"x":1}' }] })).toBe(
      '{"x":1}'
    );
  });
});

describe('extractJsonObject', () => {
  it('parses a bare object', () => {
    expect(extractJsonObject('{"summary":"ok"}')).toEqual({ summary: 'ok' });
  });

  it('parses an object wrapped in a code fence', () => {
    expect(extractJsonObject('```json\n{"summary":"ok"}\n```')).toEqual({ summary: 'ok' });
  });

  it('parses an object surrounded by chatter', () => {
    expect(extractJsonObject('أهلاً، الرد: {"summary":"ok"} وبس')).toEqual({ summary: 'ok' });
  });

  it('ignores braces inside strings', () => {
    expect(extractJsonObject('{"summary":"a } b"}')).toEqual({ summary: 'a } b' });
  });

  it('returns null when there is no object', () => {
    expect(extractJsonObject('مفيش JSON هنا')).toBeNull();
    expect(extractJsonObject('{"broken": ')).toBeNull();
    expect(extractJsonObject('[1,2]')).toBeNull();
  });
});

describe('sanitizeRecord', () => {
  const valid = {
    kind: 'lead',
    name: 'أحمد',
    company: 'النور',
    phone: '+201012345678',
    daysOpen: 3,
    notes: 'x'.repeat(900),
    activities: [
      { kind: 'مكالمة', subject: 'متابعة', when: 'امبارح', done: true },
      { subject: '' },
    ],
  };

  it('keeps the shape and trims the long note', () => {
    const record = sanitizeRecord(valid);
    expect(record?.kind).toBe('lead');
    expect(record?.name).toBe('أحمد');
    expect(record?.notes).toHaveLength(600);
    expect(record?.activities).toHaveLength(1);
    expect(record?.activities[0]?.done).toBe(true);
  });

  it('rejects a body without a kind or a name', () => {
    expect(sanitizeRecord({ name: 'أحمد' })).toBeNull();
    expect(sanitizeRecord({ kind: 'lead', name: '   ' })).toBeNull();
    expect(sanitizeRecord(null)).toBeNull();
    expect(sanitizeRecord('lead')).toBeNull();
  });

  it('caps the activity list', () => {
    const activities = Array.from({ length: 20 }, (_, index) => ({
      subject: `متابعة ${index}`,
    }));
    expect(sanitizeRecord({ ...valid, activities })?.activities).toHaveLength(8);
  });

  it('turns a non-numeric age into null', () => {
    expect(sanitizeRecord({ ...valid, daysOpen: 'كذا' })?.daysOpen).toBeNull();
  });
});
