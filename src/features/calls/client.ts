import { supabase, supabasePublishableKey, supabaseUrl } from '../../lib/supabase';
import type { CallAnalysis, CallObjection } from './types';

/**
 * The calls side of `ai-assist`. Audio never leaves this path: the file goes to
 * the private bucket first, then its bytes go to the function, and the function
 * is the only place the model sees it.
 */

const FUNCTION_URL = `${supabaseUrl}/functions/v1/ai-assist`;
const TRANSCRIBE_TIMEOUT_MS = 180_000;
const ANALYSE_TIMEOUT_MS = 90_000;

export type CallsErrorCode =
  | 'unauthorized'
  | 'not_configured'
  | 'provider_error'
  | 'timeout'
  | 'bad_response'
  | 'too_large'
  | 'bad_request'
  | 'network'
  | 'unknown';

export class CallsError extends Error {
  readonly code: CallsErrorCode;

  constructor(code: CallsErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'CallsError';
    this.code = code;
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function readString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

function toCode(value: unknown): CallsErrorCode {
  const code = readString(value);
  switch (code) {
    case 'unauthorized':
    case 'not_configured':
    case 'provider_error':
    case 'timeout':
    case 'bad_response':
    case 'too_large':
    case 'bad_request':
      return code;
    default:
      return 'unknown';
  }
}

async function post(body: Record<string, unknown>, timeoutMs: number): Promise<unknown> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new CallsError('unauthorized');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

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
    clearTimeout(timer);
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new CallsError('timeout');
    }
    throw new CallsError('network');
  }
  clearTimeout(timer);

  const payload: unknown = await response.json().catch(() => {
    throw new CallsError('bad_response');
  });

  const envelope = asRecord(payload);
  if (!envelope) throw new CallsError('bad_response');
  if (envelope.ok !== true) {
    throw new CallsError(toCode(envelope.code), readString(envelope.message) ?? undefined);
  }
  return envelope.data ?? null;
}

/** Reads the audio bytes as base64 without the `data:` prefix. */
export function readAudioBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const comma = result.indexOf(',');
      if (comma < 0) {
        reject(new CallsError('bad_request', 'audio read failed'));
        return;
      }
      resolve(result.slice(comma + 1));
    };
    reader.onerror = () => reject(new CallsError('bad_request', 'audio read failed'));
    reader.readAsDataURL(file);
  });
}

export interface TranscribeResult {
  transcript: string;
  speakers: NonNullable<CallAnalysis['speakers']>;
}

export async function transcribeCallAudio(
  audioBase64: string,
  mimeType: string
): Promise<TranscribeResult> {
  const data = asRecord(
    await post({ action: 'transcribe', audioBase64, mimeType }, TRANSCRIBE_TIMEOUT_MS)
  );
  const transcript = readString(data?.transcript);
  if (!data || transcript === null) throw new CallsError('bad_response');
  const speakers = asRecord(data.speakers) ?? {};
  const asNumber = (value: unknown): number | null =>
    typeof value === 'number' && Number.isFinite(value) ? value : null;
  return {
    transcript,
    speakers: {
      repWords: asNumber(speakers.repWords),
      customerWords: asNumber(speakers.customerWords),
      talkRatio: asNumber(speakers.talkRatio),
      repQuestions: asNumber(speakers.repQuestions),
    },
  };
}

export interface CallReading {
  summary: string | null;
  objections: CallObjection[];
  nextStep: string | null;
  nextStepDue: string | null;
  tone: CallAnalysis['tone'] | null;
  intentScore: number | null;
  toneReason: string | null;
  raw: CallAnalysis;
}

function readObjections(value: unknown): CallObjection[] {
  if (!Array.isArray(value)) return [];
  const rows: CallObjection[] = [];
  for (const item of value) {
    const record = asRecord(item);
    const text = readString(record?.text);
    if (!text) continue;
    const status = record?.status === 'answered' ? 'answered' : 'open';
    rows.push({ text, status });
  }
  return rows;
}

function readTone(value: unknown): CallAnalysis['tone'] | null {
  return value === 'متحمس' || value === 'متردد' || value === 'رافض' || value === 'محايد'
    ? value
    : null;
}

export async function analyseCallTranscript(input: {
  transcript: string;
  context?: string;
  callDate: string;
}): Promise<CallReading> {
  const data = asRecord(
    await post(
      {
        action: 'analyze_call',
        transcript: input.transcript,
        context: input.context ?? '',
        callDate: input.callDate,
      },
      ANALYSE_TIMEOUT_MS
    )
  );
  if (!data) throw new CallsError('bad_response');

  const score = typeof data.intent_score === 'number' ? Math.round(data.intent_score) : null;
  const due = readString(data.next_step_due);
  const speakers = asRecord(data.speakers) ?? {};

  return {
    summary: readString(data.summary),
    objections: readObjections(data.objections),
    nextStep: readString(data.next_step),
    nextStepDue: due && /^\d{4}-\d{2}-\d{2}$/.test(due) ? due : null,
    tone: readTone(data.tone),
    intentScore: score === null ? null : Math.max(0, Math.min(100, score)),
    toneReason: readString(data.tone_reason),
    raw: {
      ...(data as CallAnalysis),
      speakers: {
        repWords: typeof speakers.repWords === 'number' ? speakers.repWords : null,
        customerWords: typeof speakers.customerWords === 'number' ? speakers.customerWords : null,
        talkRatio: typeof speakers.talkRatio === 'number' ? speakers.talkRatio : null,
        repQuestions: typeof speakers.repQuestions === 'number' ? speakers.repQuestions : null,
      },
    },
  };
}
