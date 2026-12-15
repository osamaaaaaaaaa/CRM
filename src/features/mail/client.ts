import { supabase, supabasePublishableKey, supabaseUrl } from '../../lib/supabase';
import type {
  MailErrorCode,
  MailMessage,
  MailStatus,
  MailThread,
  OutgoingMail,
  SentMail,
} from './types';

/**
 * The one client module for email. It talks to the `mail` edge function, which
 * owns the Google client secret and the refresh token: nothing here knows a
 * client id, a client secret or a token, so a leaked bundle leaks no mailbox.
 */

const FUNCTION_URL = `${supabaseUrl}/functions/v1/mail`;
const TIMEOUT_MS = 30_000;

export class MailError extends Error {
  readonly code: MailErrorCode;

  constructor(code: MailErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'MailError';
    this.code = code;
  }
}

interface Envelope {
  ok?: unknown;
  code?: unknown;
  message?: unknown;
  configured?: unknown;
  connected?: unknown;
  address?: unknown;
  url?: unknown;
  mailbox?: unknown;
  messages?: unknown;
  id?: unknown;
  threadId?: unknown;
  from?: unknown;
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
  if (!token) throw new MailError('unauthorized');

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
    throw new MailError(name === 'AbortError' ? 'timeout' : 'network');
  } finally {
    clearTimeout(timer);
  }

  if (response.status === 404) throw new MailError('not_deployed');
  if (response.status === 401 || response.status === 403) throw new MailError('unauthorized');

  let envelope: Envelope;
  try {
    envelope = (await response.json()) as Envelope;
  } catch {
    throw new MailError('network');
  }

  if (envelope.ok === false) {
    const code = readString(envelope.code);
    throw new MailError(toErrorCode(code), readString(envelope.message) ?? undefined);
  }
  if (!response.ok) throw new MailError('network');
  return envelope;
}

function toErrorCode(code: string | null): MailErrorCode {
  switch (code) {
    case 'not_configured':
    case 'not_deployed':
    case 'unauthorized':
    case 'not_connected':
    case 'needs_reconnect':
    case 'bad_request':
    case 'bad_response':
    case 'google_error':
    case 'db_error':
    case 'network':
    case 'timeout':
      return code;
    default:
      return 'google_error';
  }
}

export async function fetchMailStatus(): Promise<MailStatus> {
  const envelope = await post({ action: 'status' });
  return {
    configured: envelope.configured === true,
    connected: envelope.connected === true,
    address: readString(envelope.address),
  };
}

/**
 * The Google consent URL. The caller navigates to it, and the function returns
 * the browser to `returnPath` when Google comes back.
 */
export async function fetchMailConnectUrl(returnPath: string): Promise<string> {
  const envelope = await post({ action: 'connect', returnPath });
  const url = readString(envelope.url);
  if (!url || !url.startsWith('https://accounts.google.com/')) throw new MailError('bad_response');
  return url;
}

function toMessage(value: unknown): MailMessage | null {
  const record = asRecord(value);
  if (!record) return null;
  const id = readString(record.id);
  const date = readString(record.date);
  if (!id || !date) return null;
  return {
    id,
    threadId: readString(record.threadId) ?? '',
    from: readString(record.from) ?? '',
    to: readString(record.to) ?? '',
    subject: readString(record.subject) ?? '',
    date,
    snippet: readString(record.snippet) ?? '',
    body: typeof record.body === 'string' ? record.body : '',
    messageId: readString(record.messageId),
  };
}

export async function fetchMailThread(address: string): Promise<MailThread> {
  const envelope = await post({ action: 'thread', address });
  const messages = Array.isArray(envelope.messages)
    ? envelope.messages.map(toMessage).filter((m): m is MailMessage => m !== null)
    : [];
  return {
    address: readString(envelope.address) ?? address,
    mailbox: readString(envelope.mailbox) ?? '',
    messages,
  };
}

export async function sendMailMessage(mail: OutgoingMail): Promise<SentMail> {
  const envelope = await post({ action: 'send', ...mail });
  const id = readString(envelope.id);
  if (!id) throw new MailError('bad_response');
  return {
    id,
    threadId: readString(envelope.threadId) ?? '',
    from: readString(envelope.from) ?? '',
  };
}

export async function disconnectMailbox(): Promise<void> {
  await post({ action: 'disconnect' });
}
