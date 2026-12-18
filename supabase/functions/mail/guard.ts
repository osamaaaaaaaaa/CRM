import { base64UrlEncode, encodeUtf8, normalizeEmail, type ParsedMail } from './gmail.ts';

export type RecordKind = 'lead' | 'contact' | 'company';
export type RecordRef = { kind: RecordKind; id: string; address: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function recordRef(input: Record<string, unknown>): RecordRef | null {
  const { kind, recordId, address } = input;
  if (kind !== 'lead' && kind !== 'contact' && kind !== 'company') return null;
  if (typeof recordId !== 'string' || !UUID.test(recordId)) return null;
  if (typeof address !== 'string') return null;
  const clean = normalizeEmail(address);
  // Skip unsupported quoted local parts rather than passing Gmail any query syntax.
  if (!clean || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+$/.test(clean)) return null;
  return { kind, id: recordId.toLowerCase(), address: clean };
}

export function recordColumns(ref: RecordRef) {
  return { record_id: ref.id, record_kind: ref.kind, address: ref.address };
}

export function recordLinks(ref: RecordRef) {
  return { [`${ref.kind}_id`]: ref.id, address: ref.address };
}

export function searchWindow(ref: RecordRef, started: string, through: string | null): string {
  const upper = Math.floor(Date.parse(started) / 1000) + 1;
  const lower = through
    ? ` after:${Math.max(0, Math.floor(Date.parse(through) / 1000) - 1800)}`
    : '';
  return `-in:drafts {from:"${ref.address}" to:"${ref.address}"} before:${upper}${lower}`;
}

function headerAddresses(header: string): string[] {
  // Split address lists on commas outside quoted display names; use only the mailbox
  // portion inside angle brackets when present, never email-shaped display names.
  return (header.match(/(?:"(?:\\.|[^"\\])*"|[^",])+/g) ?? []).flatMap((entry) => {
    const angle = /<([^<>]+)>\s*$/.exec(entry);
    const address = normalizeEmail(angle ? angle[1] : entry);
    return address ? [address] : [];
  });
}

export function messageMatches(message: ParsedMail, ref: RecordRef): boolean {
  return (
    Boolean(message.id) &&
    [...headerAddresses(message.from), ...headerAddresses(message.to)].includes(ref.address)
  );
}

export function callbackPath(): string {
  return '/settings/mail';
}

export function decodeBase64(value: string): Uint8Array<ArrayBuffer> {
  const raw = value.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(raw + '='.repeat((4 - (raw.length % 4)) % 4)), (c) =>
    c.charCodeAt(0)
  );
}

export async function pkceChallenge(verifier: string): Promise<string> {
  return base64UrlEncode(
    new Uint8Array(await crypto.subtle.digest('SHA-256', encodeUtf8(verifier)))
  );
}

async function cipherKey(secret: string): Promise<CryptoKey> {
  const bytes = decodeBase64(secret);
  if (bytes.length !== 32) throw new Error('MAIL_CREDENTIAL_KEY must contain 32 random bytes');
  return crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function encryptCredential(
  secret: string,
  context: string,
  value: string
): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: encodeUtf8(context) },
    await cipherKey(secret),
    encodeUtf8(value)
  );
  return `gcm1.${base64UrlEncode(iv)}.${base64UrlEncode(new Uint8Array(data))}`;
}

export async function decryptCredential(
  secret: string,
  context: string,
  value: string
): Promise<string> {
  const [version, iv, data, extra] = value.split('.');
  if (version !== 'gcm1' || !iv || !data || extra !== undefined)
    throw new Error('unsupported credential');
  const opened = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: decodeBase64(iv), additionalData: encodeUtf8(context) },
    await cipherKey(secret),
    decodeBase64(data)
  );
  return new TextDecoder().decode(opened);
}
