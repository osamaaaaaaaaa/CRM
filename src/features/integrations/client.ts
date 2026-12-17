import { supabase, supabasePublishableKey, supabaseUrl } from '../../lib/supabase';
import type {
  EtaDocument,
  EtaStatus,
  IntegrationEvent,
  IntegrationEventKind,
  IntegrationState,
  IntegrationStatus,
  PaymentLinkResult,
  PaymentRequest,
  PaymentRequestStatus,
  ProviderId,
  PushResult,
  RecordType,
  SendResult,
  SubmitResult,
  TestResult,
  WhatsAppDirection,
  WhatsAppMessage,
  WhatsAppMessageStatus,
} from './types';

/**
 * The one client module for the integrations screen.
 *
 * Every call goes to the `integrations` edge function, which holds the service key and is
 * the only thing that can read a tenant's stored credentials. Nothing here ever receives a
 * key: a saved secret comes back as a masked hint, and that is the whole contract.
 */

const FUNCTION_URL = `${supabaseUrl}/functions/v1/integrations`;
const TIMEOUT_MS = 45_000;

export type IntegrationErrorCode =
  | 'not_deployed'
  | 'unauthorized'
  | 'forbidden'
  | 'not_connected'
  | 'bad_request'
  | 'provider_error'
  | 'db_error'
  | 'not_supported'
  | 'network'
  | 'timeout';

export class IntegrationError extends Error {
  readonly code: IntegrationErrorCode;

  constructor(code: IntegrationErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'IntegrationError';
    this.code = code;
  }
}

type Envelope = Record<string, unknown>;

function readString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

function readNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asStringMap(value: unknown): Record<string, string> {
  const record = asRecord(value);
  if (!record) return {};
  const out: Record<string, string> = {};
  for (const [key, raw] of Object.entries(record)) {
    if (typeof raw === 'string') out[key] = raw;
  }
  return out;
}

async function post(action: string, payload: Record<string, unknown> = {}): Promise<Envelope> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new IntegrationError('unauthorized');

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
      body: JSON.stringify({ action, ...payload }),
      signal: controller.signal,
    });
  } catch (error) {
    const name = asRecord(error)?.name;
    throw new IntegrationError(name === 'AbortError' ? 'timeout' : 'network');
  } finally {
    clearTimeout(timer);
  }

  if (response.status === 404) throw new IntegrationError('not_deployed');
  if (response.status === 401) throw new IntegrationError('unauthorized');
  if (response.status === 403) throw new IntegrationError('forbidden');

  let envelope: Envelope;
  try {
    envelope = (await response.json()) as Envelope;
  } catch {
    throw new IntegrationError('network');
  }

  if (envelope.ok === false) {
    throw new IntegrationError(
      toErrorCode(readString(envelope.code)),
      readString(envelope.message) ?? undefined
    );
  }
  if (!response.ok) throw new IntegrationError('network');
  return envelope;
}

function toErrorCode(code: string | null): IntegrationErrorCode {
  switch (code) {
    case 'not_deployed':
    case 'unauthorized':
    case 'forbidden':
    case 'not_connected':
    case 'bad_request':
    case 'provider_error':
    case 'db_error':
    case 'not_supported':
    case 'network':
    case 'timeout':
      return code;
    default:
      return 'provider_error';
  }
}

const PROVIDERS: ProviderId[] = ['whatsapp', 'paymob', 'fawry', 'eta', 'daftra', 'qeed'];

function toProvider(value: unknown): ProviderId | null {
  const text = readString(value);
  return text && (PROVIDERS as string[]).includes(text) ? (text as ProviderId) : null;
}

function toStatus(value: unknown): IntegrationStatus {
  const text = readString(value);
  if (text === 'connected' || text === 'error') return text;
  return 'not_connected';
}

function toIntegration(value: unknown): IntegrationState | null {
  const record = asRecord(value);
  if (!record) return null;
  const provider = toProvider(record.provider);
  if (!provider) return null;
  return {
    provider,
    status: toStatus(record.status),
    config: asStringMap(record.config),
    secretHints: asStringMap(record.secretHints),
    lastError: readString(record.lastError),
    lastErrorAt: readString(record.lastErrorAt),
    lastOkAt: readString(record.lastOkAt),
    connectedAt: readString(record.connectedAt),
  };
}

function toEvent(value: unknown): IntegrationEvent | null {
  const record = asRecord(value);
  if (!record) return null;
  const id = readString(record.id);
  const kind = readString(record.kind);
  const status = readString(record.status);
  const createdAt = readString(record.createdAt);
  if (!id || !kind || !createdAt) return null;
  if (status !== 'ok' && status !== 'error' && status !== 'ignored') return null;
  return {
    id,
    provider: toProvider(record.provider),
    kind: kind as IntegrationEventKind,
    status,
    message: readString(record.message),
    createdAt,
  };
}

const RECORD_TYPES: RecordType[] = ['lead', 'deal', 'contact', 'invoice', 'company'];

function toRecordType(value: unknown): RecordType | null {
  const text = readString(value);
  return text && (RECORD_TYPES as string[]).includes(text) ? (text as RecordType) : null;
}

function toWhatsAppMessage(value: unknown): WhatsAppMessage | null {
  const record = asRecord(value);
  if (!record) return null;
  const id = readString(record.id);
  const direction = readString(record.direction);
  const status = readString(record.status);
  const phone = readString(record.phone);
  const body = readString(record.body);
  const createdAt = readString(record.createdAt);
  if (!id || !phone || !body || !createdAt) return null;
  if (direction !== 'outbound' && direction !== 'inbound') return null;
  return {
    id,
    direction: direction as WhatsAppDirection,
    status: (status ?? 'queued') as WhatsAppMessageStatus,
    wamid: readString(record.wamid),
    phone,
    body,
    error: readString(record.error),
    recordType: toRecordType(record.recordType),
    recordId: readString(record.recordId),
    createdAt,
  };
}

function toPaymentRequest(value: unknown): PaymentRequest | null {
  const record = asRecord(value);
  if (!record) return null;
  const id = readString(record.id);
  const provider = readString(record.provider);
  const invoiceId = readString(record.invoiceId);
  const reference = readString(record.reference);
  const amountMinor = readNumber(record.amountMinor);
  const createdAt = readString(record.createdAt);
  if (!id || !invoiceId || !reference || amountMinor === null || !createdAt) return null;
  if (provider !== 'paymob' && provider !== 'fawry') return null;
  return {
    id,
    provider,
    status: (readString(record.status) ?? 'created') as PaymentRequestStatus,
    invoiceId,
    invoiceNumber: readString(record.invoiceNumber),
    amountMinor,
    currency: readString(record.currency) ?? 'EGP',
    reference,
    checkoutUrl: readString(record.checkoutUrl),
    providerReference: readString(record.providerReference),
    method: readString(record.method),
    failureReason: readString(record.failureReason),
    paidAt: readString(record.paidAt),
    createdAt,
  };
}

function toEtaDocument(value: unknown): EtaDocument | null {
  const record = asRecord(value);
  if (!record) return null;
  const id = readString(record.id);
  const invoiceId = readString(record.invoiceId);
  const status = readString(record.status);
  const submittedAt = readString(record.submittedAt);
  if (!id || !invoiceId || !submittedAt) return null;
  return {
    id,
    invoiceId,
    invoiceNumber: readString(record.invoiceNumber),
    status: (status ?? 'submitted') as EtaStatus,
    submissionId: readString(record.submissionId),
    etaUuid: readString(record.etaUuid),
    etaLongId: readString(record.etaLongId),
    qr: readString(record.qr),
    errors: asArray(record.errors)
      .map((item) => readString(item))
      .filter((item): item is string => item !== null),
    submittedAt,
  };
}

export async function fetchIntegrations(): Promise<IntegrationState[]> {
  const envelope = await post('list');
  return asArray(envelope.integrations)
    .map(toIntegration)
    .filter((item): item is IntegrationState => item !== null);
}

export async function saveIntegration(input: {
  provider: ProviderId;
  config: Record<string, string>;
  secrets: Record<string, string>;
}): Promise<IntegrationState | null> {
  const envelope = await post('save', input);
  return toIntegration(envelope.integration);
}

export async function testIntegration(provider: ProviderId): Promise<TestResult> {
  const envelope = await post('test', { provider });
  return {
    ok: envelope.ok === true,
    message: readString(envelope.message),
    detail: readString(envelope.detail),
  };
}

export async function disconnectIntegration(provider: ProviderId): Promise<void> {
  await post('disconnect', { provider });
}

export async function fetchIntegrationEvents(limit = 30): Promise<IntegrationEvent[]> {
  const envelope = await post('events', { limit });
  return asArray(envelope.events)
    .map(toEvent)
    .filter((item): item is IntegrationEvent => item !== null);
}

export async function sendWhatsAppMessage(input: {
  recordType: RecordType;
  recordId: string;
  phone: string;
  body: string;
}): Promise<SendResult> {
  const envelope = await post('whatsapp_send', input);
  return {
    ok: envelope.ok === true,
    wamid: readString(envelope.wamid),
    error: readString(envelope.message),
  };
}

export async function fetchWhatsAppMessages(limit = 30): Promise<WhatsAppMessage[]> {
  const envelope = await post('whatsapp_messages', { limit });
  return asArray(envelope.messages)
    .map(toWhatsAppMessage)
    .filter((item): item is WhatsAppMessage => item !== null);
}

export async function createPaymentLink(invoiceId: string): Promise<PaymentLinkResult> {
  const envelope = await post('payment_link', { invoiceId });
  return {
    ok: envelope.ok === true,
    request: toPaymentRequest(envelope.request),
    error: readString(envelope.message),
  };
}

export async function fetchPaymentRequests(limit = 30): Promise<PaymentRequest[]> {
  const envelope = await post('payments', { limit });
  return asArray(envelope.requests)
    .map(toPaymentRequest)
    .filter((item): item is PaymentRequest => item !== null);
}

export async function submitInvoiceToEta(invoiceId: string): Promise<SubmitResult> {
  const envelope = await post('eta_submit', { invoiceId });
  return {
    ok: envelope.ok === true,
    document: toEtaDocument(envelope.document),
    missing: asArray(envelope.missing)
      .map((item) => readString(item))
      .filter((item): item is string => item !== null),
    error: readString(envelope.message),
  };
}

export async function fetchEtaDocuments(limit = 30): Promise<EtaDocument[]> {
  const envelope = await post('eta_documents', { limit });
  return asArray(envelope.documents)
    .map(toEtaDocument)
    .filter((item): item is EtaDocument => item !== null);
}

export async function pushToAccounting(
  provider: 'daftra' | 'qeed',
  kinds: Array<'customers' | 'invoices' | 'payments'>
): Promise<PushResult> {
  const envelope = await post('accounting_push', { provider, kinds });
  const pushed: Record<string, number> = {};
  const counts = asRecord(envelope.pushed);
  if (counts) {
    for (const [key, value] of Object.entries(counts)) {
      const number = readNumber(value);
      if (number !== null) pushed[key] = number;
    }
  }
  return { ok: envelope.ok === true, pushed, error: readString(envelope.message) };
}
