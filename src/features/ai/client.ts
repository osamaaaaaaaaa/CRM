import { supabase, supabasePublishableKey, supabaseUrl } from '../../lib/supabase';
import type {
  AiErrorCode,
  AiExtraction,
  AiFollowUp,
  AiRecordSnapshot,
  AiStatus,
  AiSummary,
} from './types';

/**
 * The one client module for the AI assists. It talks to the `ai-assist` edge
 * function, which owns the provider key: nothing here knows a provider name, a
 * model id or a key, so switching provider never touches the bundle.
 */

const FUNCTION_URL = `${supabaseUrl}/functions/v1/ai-assist`;
const TIMEOUT_MS = 60_000;

export class AiError extends Error {
  readonly code: AiErrorCode;

  constructor(code: AiErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'AiError';
    this.code = code;
  }
}

interface Envelope {
  ok?: unknown;
  code?: unknown;
  configured?: unknown;
  provider?: unknown;
  model?: unknown;
  data?: unknown;
  message?: unknown;
}

function readString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

async function post(body: Record<string, unknown>): Promise<Envelope> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new AiError('unauthorized');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(FUNCTION_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: supabasePublishableKey,
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (error) {
    const name =
      typeof error === 'object' && error !== null ? (error as { name?: unknown }).name : null;
    throw new AiError(name === 'AbortError' ? 'timeout' : 'network');
  } finally {
    clearTimeout(timer);
  }

  if (response.status === 404) throw new AiError('not_deployed');
  if (response.status === 401 || response.status === 403) throw new AiError('unauthorized');

  let envelope: Envelope;
  try {
    envelope = (await response.json()) as Envelope;
  } catch {
    throw new AiError('network');
  }

  if (envelope.ok === false) {
    const code = readString(envelope.code);
    throw new AiError(toErrorCode(code), readString(envelope.message) ?? undefined);
  }
  if (!response.ok) {
    throw new AiError('network');
  }
  return envelope;
}

function toErrorCode(code: string | null): AiErrorCode {
  switch (code) {
    case 'not_configured':
    case 'not_deployed':
    case 'unauthorized':
    case 'bad_request':
    case 'bad_response':
    case 'provider_error':
    case 'timeout':
    case 'network':
      return code;
    default:
      return 'provider_error';
  }
}

export async function fetchAiStatus(): Promise<AiStatus> {
  const envelope = await post({ action: 'status' });
  return {
    configured: envelope.configured === true,
    provider: readString(envelope.provider) ?? '',
    model: readString(envelope.model),
  };
}

export async function summarizeRecord(record: AiRecordSnapshot): Promise<AiSummary> {
  const envelope = await post({ action: 'summarize', record });
  const data = asRecord(envelope.data);
  const summary = readString(data?.summary);
  const nextStep = readString(data?.next_step);
  const why = readString(data?.why);
  if (!summary || !nextStep) throw new AiError('bad_response');
  return { summary, nextStep, why: why ?? '' };
}

export async function draftFollowUp(record: AiRecordSnapshot): Promise<AiFollowUp> {
  const envelope = await post({ action: 'followup', record });
  const data = asRecord(envelope.data);
  const message = readString(data?.message);
  if (!message) throw new AiError('bad_response');
  return { message };
}

export async function extractFromConversation(conversation: string): Promise<AiExtraction> {
  const envelope = await post({ action: 'extract', conversation });
  const data = asRecord(envelope.data);
  if (!data) throw new AiError('bad_response');
  return {
    name: readString(data.name),
    company: readString(data.company),
    jobTitle: readString(data.job_title),
    phone: readString(data.phone),
    email: readString(data.email),
    source: readString(data.source),
    city: readString(data.city),
    interest: readString(data.interest),
    budgetEgp: readString(data.budget_egp),
  };
}
