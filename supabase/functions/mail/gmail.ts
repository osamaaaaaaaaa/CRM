/**
 * Pure Gmail helpers for the `mail` edge function: base64url, an RFC 2047
 * header, the RFC 2822 message the send call takes, and the walk over a Gmail
 * payload that turns it into plain text.
 *
 * No network, no Deno globals and no Supabase client, so the app's own test
 * suite exercises every branch of this file (src/features/mail/gmail.test.ts)
 * without a mailbox and without a running function.
 */

export interface GmailPart {
  mimeType?: string;
  filename?: string;
  headers?: Array<{ name?: string; value?: string }>;
  body?: { data?: string; size?: number; attachmentId?: string };
  parts?: GmailPart[];
}

export interface GmailMessage {
  id?: string;
  threadId?: string;
  labelIds?: string[];
  snippet?: string;
  internalDate?: string;
  payload?: GmailPart;
}

/** One message as the CRM renders it. Every field is already text, never HTML. */
export interface ParsedMail {
  id: string;
  threadId: string;
  from: string;
  to: string;
  subject: string;
  /** ISO timestamp. */
  date: string;
  snippet: string;
  body: string;
  /** The RFC 2822 id, kept so a reply can carry In-Reply-To and stay in the thread. */
  messageId: string | null;
}

export interface OutgoingMessage {
  to: string;
  from?: string;
  subject: string;
  body: string;
  inReplyTo?: string | null;
  references?: string | null;
}

const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Standard base64, padded. The MIME body needs the real alphabet, not base64url. */
export function base64Encode(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i] ?? 0;
    const hasB = i + 1 < bytes.length;
    const hasC = i + 2 < bytes.length;
    const b = bytes[i + 1] ?? 0;
    const c = bytes[i + 2] ?? 0;
    out += BASE64.charAt(a >> 2);
    out += BASE64.charAt(((a & 0x03) << 4) | (b >> 4));
    out += hasB ? BASE64.charAt(((b & 0x0f) << 2) | (c >> 6)) : '=';
    out += hasC ? BASE64.charAt(c & 0x3f) : '=';
  }
  return out;
}

/** base64url without padding, the shape the Gmail API uses for `raw` and bodies. */
export function base64UrlEncode(bytes: Uint8Array): string {
  return base64Encode(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function base64UrlDecode(text: string): Uint8Array {
  const normalised = text.replace(/-/g, '+').replace(/_/g, '/').replace(/\s+/g, '');
  const padded = normalised + '='.repeat((4 - (normalised.length % 4)) % 4);
  const bytes: number[] = [];
  for (let i = 0; i < padded.length; i += 4) {
    const c0 = padded.charAt(i);
    const c1 = padded.charAt(i + 1);
    const c2 = padded.charAt(i + 2);
    const c3 = padded.charAt(i + 3);
    const sextet = (char: string): number => Math.max(0, BASE64.indexOf(char));
    const triple = (sextet(c0) << 18) | (sextet(c1) << 12) | (sextet(c2) << 6) | sextet(c3);
    bytes.push((triple >> 16) & 0xff);
    if (c2 !== '=') bytes.push((triple >> 8) & 0xff);
    if (c3 !== '=') bytes.push(triple & 0xff);
  }
  return new Uint8Array(bytes);
}

export function decodeBase64UrlText(text: string): string {
  return new TextDecoder().decode(base64UrlDecode(text));
}

export function encodeUtf8(text: string): Uint8Array<ArrayBuffer> {
  return new TextEncoder().encode(text);
}

/** A header value that survives Arabic: ASCII stays as it is, anything else is encoded-word. */
export function encodeMimeHeader(value: string): string {
  const collapsed = value.replace(/[\r\n]+/g, ' ').trim();
  if (/^[\x20-\x7e]*$/.test(collapsed)) return collapsed;
  return `=?UTF-8?B?${base64Encode(encodeUtf8(collapsed))}?=`;
}

export function headerValue(part: GmailPart | undefined, name: string): string {
  const wanted = name.toLowerCase();
  const header = (part?.headers ?? []).find((h) => (h.name ?? '').toLowerCase() === wanted);
  return (header?.value ?? '').trim();
}

const ENTITIES: Record<string, string> = {
  '&nbsp;': ' ',
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
};

export function htmlToText(html: string): string {
  const withoutBlocks = html
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|li|h[1-6])>/gi, '\n');
  const withoutTags = withoutBlocks.replace(/<[^>]+>/g, ' ');
  const decoded = withoutTags
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&[a-z#0-9]+;/gi, (entity) => ENTITIES[entity.toLowerCase()] ?? entity);
  return decoded
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim();
}

/**
 * The readable text of a message: the first text/plain part wins, an HTML-only
 * message falls back to stripped text, and a multipart container is walked in
 * order. Attachments are skipped, because their `body.data` is the file.
 */
export function extractBody(part: GmailPart | undefined): string {
  if (!part) return '';
  const isAttachment = (part.filename ?? '') !== '' || part.body?.attachmentId !== undefined;
  const mime = (part.mimeType ?? '').toLowerCase();

  if (mime === 'text/plain' && !isAttachment && part.body?.data) {
    return decodeBase64UrlText(part.body.data);
  }
  if (mime === 'text/html' && !isAttachment && part.body?.data) {
    return htmlToText(decodeBase64UrlText(part.body.data));
  }
  for (const child of part.parts ?? []) {
    const found = extractBody(child);
    if (found.trim() !== '') return found;
  }
  return '';
}

export function parseMessage(message: GmailMessage): ParsedMail {
  const payload = message.payload;
  const body = extractBody(payload).trim();
  const dateHeader = headerValue(payload, 'date');
  const parsedDate = dateHeader === '' ? Number.NaN : Date.parse(dateHeader);
  const internal = Number(message.internalDate ?? Number.NaN);
  const date = Number.isNaN(parsedDate)
    ? Number.isNaN(internal)
      ? new Date(0).toISOString()
      : new Date(internal).toISOString()
    : new Date(parsedDate).toISOString();

  return {
    id: message.id ?? '',
    threadId: message.threadId ?? '',
    from: headerValue(payload, 'from'),
    to: headerValue(payload, 'to'),
    subject: headerValue(payload, 'subject'),
    date,
    snippet: (message.snippet ?? '').trim(),
    body: body === '' ? (message.snippet ?? '').trim() : body.slice(0, 8000),
    messageId: messageIdHeader(payload),
  };
}

/** Gmail search that finds both sides of the conversation with one address. */
export function buildSearchQuery(address: string): string {
  const clean = address.trim();
  return `from:${clean} OR to:${clean}`;
}

export function normalizeEmail(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().toLowerCase();
  if (trimmed.length < 3 || trimmed.length > 320) return null;
  if (!/^[^@\s]+@[^@\s.]+\.[^@\s]+$/.test(trimmed)) return null;
  return trimmed;
}

/** The address inside `"Osama" <osama@example.com>`, lowercased. */
export function addressOf(value: string): string | null {
  const angle = /<([^>]+)>/.exec(value);
  return normalizeEmail(angle ? angle[1] : value);
}

function wrap76(text: string): string {
  const lines: string[] = [];
  for (let i = 0; i < text.length; i += 76) lines.push(text.slice(i, i + 76));
  return lines.join('\r\n');
}

/**
 * A plain-text message the Gmail send endpoint accepts as `raw`. The body is
 * base64 so Arabic survives any transport, and the subject is an encoded-word
 * for the same reason. No HTML part: a text mail cannot carry a tracker and
 * reads the same in every client.
 */
export function buildMimeMessage(message: OutgoingMessage, now: Date = new Date()): string {
  const lines = [
    ...(message.from ? [`From: ${message.from.trim()}`] : []),
    `To: ${message.to.trim()}`,
    `Subject: ${encodeMimeHeader(message.subject)}`,
    `Date: ${now.toUTCString()}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
  ];
  if (message.inReplyTo) lines.push(`In-Reply-To: ${message.inReplyTo.trim()}`);
  if (message.references) lines.push(`References: ${message.references.trim()}`);
  const body = wrap76(base64Encode(encodeUtf8(message.body)));
  return `${lines.join('\r\n')}\r\n\r\n${body}\r\n`;
}

/** The RFC 2822 id a reply has to carry so Gmail keeps it in the same thread. */
export function messageIdHeader(part: GmailPart | undefined): string | null {
  const value = headerValue(part, 'message-id');
  return value === '' ? null : value;
}
