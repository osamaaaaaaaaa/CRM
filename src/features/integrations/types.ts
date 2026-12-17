/** The six integrations a tenant can connect, and the state the screen reads. */
export type ProviderId = 'whatsapp' | 'paymob' | 'fawry' | 'eta' | 'daftra' | 'qeed';

export type IntegrationStatus = 'not_connected' | 'connected' | 'error';

/**
 * What the screen knows about one provider. There is no key in this shape on purpose: the
 * server sends a masked hint per saved secret and nothing else.
 */
export interface IntegrationState {
  provider: ProviderId;
  status: IntegrationStatus;
  config: Record<string, string>;
  secretHints: Record<string, string>;
  lastError: string | null;
  lastErrorAt: string | null;
  lastOkAt: string | null;
  connectedAt: string | null;
}

export type IntegrationEventKind =
  | 'connect'
  | 'test'
  | 'disconnect'
  | 'send'
  | 'receive'
  | 'payment_link'
  | 'payment_callback'
  | 'eta_submit'
  | 'accounting_push'
  | 'webhook';

export interface IntegrationEvent {
  id: string;
  provider: ProviderId | null;
  kind: IntegrationEventKind;
  status: 'ok' | 'error' | 'ignored';
  message: string | null;
  createdAt: string;
}

export type WhatsAppDirection = 'outbound' | 'inbound';
export type WhatsAppMessageStatus =
  'queued' | 'sent' | 'delivered' | 'read' | 'failed' | 'received';

export interface WhatsAppMessage {
  id: string;
  direction: WhatsAppDirection;
  status: WhatsAppMessageStatus;
  wamid: string | null;
  phone: string;
  body: string;
  error: string | null;
  recordType: RecordType | null;
  recordId: string | null;
  createdAt: string;
}

export type RecordType = 'lead' | 'deal' | 'contact' | 'invoice' | 'company';

export type PaymentRequestStatus = 'created' | 'paid' | 'failed' | 'expired' | 'canceled';

export interface PaymentRequest {
  id: string;
  provider: 'paymob' | 'fawry';
  status: PaymentRequestStatus;
  invoiceId: string;
  invoiceNumber: string | null;
  amountMinor: number;
  currency: string;
  reference: string;
  checkoutUrl: string | null;
  providerReference: string | null;
  method: string | null;
  failureReason: string | null;
  paidAt: string | null;
  createdAt: string;
}

export type EtaStatus = 'submitted' | 'accepted' | 'rejected' | 'failed';

export interface EtaDocument {
  id: string;
  invoiceId: string;
  invoiceNumber: string | null;
  status: EtaStatus;
  submissionId: string | null;
  etaUuid: string | null;
  etaLongId: string | null;
  qr: string | null;
  errors: string[];
  submittedAt: string;
}

export interface TestResult {
  ok: boolean;
  message: string | null;
  detail: string | null;
}

export interface SendResult {
  ok: boolean;
  wamid: string | null;
  error: string | null;
}

export interface PaymentLinkResult {
  ok: boolean;
  request: PaymentRequest | null;
  error: string | null;
}

export interface SubmitResult {
  ok: boolean;
  document: EtaDocument | null;
  missing: string[];
  error: string | null;
}

export interface PushResult {
  ok: boolean;
  pushed: Record<string, number>;
  error: string | null;
}
