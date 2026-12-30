/**
 * `integrations` — the server half of every per-tenant connection.
 *
 * This is a SaaS product, so a connection belongs to the company that entered it: the
 * keys are stored on that tenant's rows, used only for that tenant's records, and no key
 * is global to the product. The app is a public static bundle, so the browser never holds
 * a key and never reads one back: it posts a key once to this function, and afterwards it
 * sees a masked hint.
 *
 * Where the keys live (see supabase/migrations/20261217110000_tenant_integrations.sql):
 *   public.tenant_integrations         state + non-secret config, readable by the tenant's
 *                                      members under RLS, written only here.
 *   public.tenant_integration_secrets  the keys. No grant and no policy for anon or
 *                                      authenticated: only this function, with the service
 *                                      key, can read a byte of it.
 *
 * Routes (POST unless noted)
 *   { action: 'list' }                          the six states, no keys
 *   { action: 'save', provider, config, secrets }
 *   { action: 'test', provider }                a real call to the provider, real error back
 *   { action: 'disconnect', provider }
 *   { action: 'events' }
 *   { action: 'whatsapp_send', recordType, recordId, phone, body }
 *   { action: 'whatsapp_messages' }
 *   { action: 'payment_link', invoiceId }
 *   { action: 'payments' }
 *   { action: 'eta_submit', invoiceId }
 *   { action: 'eta_documents' }
 *   { action: 'accounting_push', provider, kinds }
 *   GET  ?webhook=whatsapp&hub.mode=subscribe&hub.verify_token=…&hub.challenge=…   Meta handshake
 *   POST ?webhook=whatsapp|paymob|fawry        provider callbacks, verified by their own
 *                                              signature, never by a user session
 *
 * Deploy: `supabase functions deploy integrations --no-verify-jwt`, because the webhook
 * routes arrive without a Supabase session. Every user action is still authenticated here:
 * the bearer token is checked against /auth/v1/user, and the tenant and role come from
 * `memberships`, never from the request body.
 *
 * Secrets this function reads from the environment: SUPABASE_URL, SUPABASE_ANON_KEY and
 * SUPABASE_SERVICE_ROLE_KEY, all provided by the platform. Nothing tenant-specific is in
 * the environment.
 */

interface DenoRuntime {
  env: { get(name: string): string | undefined };
  serve(handler: (request: Request) => Promise<Response>): void;
}

const runtime = (globalThis as unknown as { Deno: DenoRuntime }).Deno;

function env(name: string): string | undefined {
  try {
    return runtime.env.get(name);
  } catch {
    return undefined;
  }
}

const SUPABASE_URL = env('SUPABASE_URL') ?? '';
const SERVICE_KEY = env('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const ANON_KEY = env('SUPABASE_ANON_KEY') ?? '';
const TIMEOUT_MS = 25_000;

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

type Provider = 'whatsapp' | 'paymob' | 'fawry' | 'eta' | 'daftra' | 'qeed';
type Json = Record<string, unknown>;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

function fail(code: string, message: string, status = 400): Response {
  return json({ ok: false, code, message }, status);
}

class ProviderError extends Error {
  readonly code: string;
  readonly detail: string | null;

  constructor(code: string, message: string, detail: string | null = null) {
    super(message);
    this.code = code;
    this.detail = detail;
  }
}

function asRecord(value: unknown): Json | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  return value as Json;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function strMap(value: unknown): Record<string, string> {
  const record = asRecord(value);
  if (!record) return {};
  const out: Record<string, string> = {};
  for (const [key, raw] of Object.entries(record)) {
    if (typeof raw === 'string') out[key] = raw;
  }
  return out;
}

async function fetchJson(
  url: string,
  init: RequestInit
): Promise<{ status: number; body: unknown; raw: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    const raw = await response.text();
    let body: unknown = null;
    try {
      body = raw === '' ? null : JSON.parse(raw);
    } catch {
      body = null;
    }
    return { status: response.status, body, raw };
  } finally {
    clearTimeout(timer);
  }
}

function toHex(buffer: ArrayBuffer): string {
  return [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function hmacHex(
  secret: string,
  message: string,
  hash: 'SHA-256' | 'SHA-512'
): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return toHex(signature);
}

async function sha256Hex(message: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(message));
  return toHex(digest);
}

function safeEqual(a: string, b: string): boolean {
  const left = a.toLowerCase();
  const right = b.toLowerCase();
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let index = 0; index < left.length; index += 1) {
    diff |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return diff === 0;
}

function mask(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length <= 4) return '…';
  return `…${trimmed.slice(-4)}`;
}

/* ------------------------------------------------------------------ store */

async function rest(path: string, init: RequestInit = {}): Promise<unknown> {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...(init.headers ?? {}),
    },
  });
  const raw = await response.text();
  if (!response.ok) {
    throw new ProviderError('db_error', `${response.status} ${raw.slice(0, 400)}`);
  }
  return raw === '' ? null : (JSON.parse(raw) as unknown);
}

interface Session {
  userId: string;
  tenantId: string;
  role: string;
}

async function currentSession(request: Request): Promise<Session | null> {
  const header = request.headers.get('Authorization') ?? '';
  if (!header.toLowerCase().startsWith('bearer ')) return null;
  const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: ANON_KEY || header.slice(7), Authorization: header },
  });
  if (!response.ok) return null;
  const user = asRecord(await response.json());
  const userId = text(user?.id);
  if (!userId) return null;

  const rows = await rest(
    `memberships?select=tenant_id,role&user_id=eq.${userId}&status=eq.active&limit=1`
  );
  const membership = Array.isArray(rows) ? asRecord(rows[0]) : null;
  const tenantId = text(membership?.tenant_id);
  if (!tenantId) return null;
  return { userId, tenantId, role: text(membership?.role) };
}

function canManage(session: Session): boolean {
  return session.role === 'owner' || session.role === 'admin';
}

interface IntegrationRow {
  id: string;
  tenant_id: string;
  provider: Provider;
  status: string;
  config: Record<string, string>;
  secret_hints: Record<string, string>;
  last_error: string | null;
  last_error_at: string | null;
  last_ok_at: string | null;
  connected_at: string | null;
}

async function getIntegration(
  tenantId: string,
  provider: Provider
): Promise<IntegrationRow | null> {
  const rows = await rest(
    `tenant_integrations?select=*&tenant_id=eq.${tenantId}&provider=eq.${provider}&limit=1`
  );
  const row = Array.isArray(rows) ? asRecord(rows[0]) : null;
  if (!row) return null;
  return {
    id: text(row.id),
    tenant_id: text(row.tenant_id),
    provider: row.provider as Provider,
    status: text(row.status),
    config: strMap(row.config),
    secret_hints: strMap(row.secret_hints),
    last_error: row.last_error === null ? null : text(row.last_error),
    last_error_at: row.last_error_at === null ? null : text(row.last_error_at),
    last_ok_at: row.last_ok_at === null ? null : text(row.last_ok_at),
    connected_at: row.connected_at === null ? null : text(row.connected_at),
  };
}

async function getSecrets(integrationId: string): Promise<Record<string, string>> {
  const rows = await rest(
    `tenant_integration_secrets?select=secrets&integration_id=eq.${integrationId}&limit=1`
  );
  const row = Array.isArray(rows) ? asRecord(rows[0]) : null;
  return strMap(row?.secrets);
}

async function upsertIntegration(
  tenantId: string,
  provider: Provider,
  patch: Json
): Promise<IntegrationRow> {
  const rows = await rest('tenant_integrations?on_conflict=tenant_id,provider', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
    body: JSON.stringify({ tenant_id: tenantId, provider, ...patch }),
  });
  const row = Array.isArray(rows) ? asRecord(rows[0]) : null;
  if (!row) throw new ProviderError('db_error', 'integration upsert returned nothing');
  return {
    id: text(row.id),
    tenant_id: text(row.tenant_id),
    provider: row.provider as Provider,
    status: text(row.status),
    config: strMap(row.config),
    secret_hints: strMap(row.secret_hints),
    last_error: row.last_error === null ? null : text(row.last_error),
    last_error_at: row.last_error_at === null ? null : text(row.last_error_at),
    last_ok_at: row.last_ok_at === null ? null : text(row.last_ok_at),
    connected_at: row.connected_at === null ? null : text(row.connected_at),
  };
}

async function saveSecrets(
  integrationId: string,
  tenantId: string,
  secrets: Record<string, string>
): Promise<void> {
  await rest('tenant_integration_secrets?on_conflict=integration_id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ integration_id: integrationId, tenant_id: tenantId, secrets }),
  });
}

async function deleteSecrets(integrationId: string): Promise<void> {
  await rest(`tenant_integration_secrets?integration_id=eq.${integrationId}`, { method: 'DELETE' });
}

async function logEvent(
  tenantId: string,
  integrationId: string | null,
  kind: string,
  status: 'ok' | 'error' | 'ignored',
  message: string | null,
  detail: Json | null = null
): Promise<void> {
  try {
    await rest('integration_events', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({
        tenant_id: tenantId,
        integration_id: integrationId,
        kind,
        status,
        message: message ? message.slice(0, 800) : null,
        detail,
      }),
    });
  } catch {
    // The log is evidence, not a dependency: a failed log write must not fail the action.
  }
}

/** The public shape of a row: no key, only the hint. */
function publicState(row: IntegrationRow): Json {
  return {
    provider: row.provider,
    status: row.status,
    config: row.config,
    secretHints: row.secret_hints,
    lastError: row.last_error,
    lastErrorAt: row.last_error_at,
    lastOkAt: row.last_ok_at,
    connectedAt: row.connected_at,
  };
}

const PROVIDERS: Provider[] = ['whatsapp', 'paymob', 'fawry', 'eta', 'daftra', 'qeed'];

const REQUIRED_CONFIG: Record<Provider, string[]> = {
  whatsapp: ['phone_number_id'],
  paymob: ['integration_id', 'iframe_id'],
  fawry: ['merchant_code'],
  eta: ['client_id', 'tax_registration_number'],
  daftra: ['subdomain'],
  qeed: ['base_url'],
};

const REQUIRED_SECRETS: Record<Provider, string[]> = {
  whatsapp: ['token', 'app_secret'],
  paymob: ['api_key', 'hmac_secret'],
  fawry: ['secure_key'],
  eta: ['client_secret'],
  daftra: ['api_key'],
  qeed: ['api_key'],
};

function toProvider(value: unknown): Provider | null {
  const candidate = text(value) as Provider;
  return PROVIDERS.includes(candidate) ? candidate : null;
}

function requireConnected(row: IntegrationRow | null, provider: Provider): IntegrationRow {
  if (!row || row.status !== 'connected') {
    throw new ProviderError('not_connected', `${provider} is not connected`);
  }
  return row;
}

/* ------------------------------------------------------------------ whatsapp */

const WA_HINTS: Record<string, string> = {
  '100': 'Phone number ID غلط.',
  '190': 'التوكن غلط أو منتهي.',
  '131026': 'الرقم مش على واتساب أو مش قادر يستقبل رسائل.',
  '131047': 'العميل مبعتش رسالة خلال ٢٤ ساعة، لازم قالب معتمد (Template) بدل النص الحر.',
  '132000': 'عدد المتغيرات في القالب مش مطابق.',
};

function waBase(config: Record<string, string>): string {
  const version = config.api_version || 'v23.0';
  return `https://graph.facebook.com/${version}/${config.phone_number_id}`;
}

function waError(body: unknown): string | null {
  const error = asRecord(asRecord(body)?.error);
  if (!error) return null;
  const code = text(error.code);
  const message = text(error.message);
  const hint = WA_HINTS[code] ?? '';
  if (!message && !hint) return null;
  return hint ? `${message} — ${hint}` : message;
}

async function whatsappTest(
  config: Record<string, string>,
  secrets: Record<string, string>
): Promise<string> {
  const response = await fetchJson(`${waBase(config)}?fields=verified_name,display_phone_number`, {
    headers: { Authorization: `Bearer ${secrets.token ?? ''}` },
  });
  if (response.status !== 200) {
    throw new ProviderError('provider_error', waError(response.body) ?? `HTTP ${response.status}`);
  }
  const body = asRecord(response.body);
  const number = text(body?.display_phone_number);
  const name = text(body?.verified_name);
  return number ? `${number}${name ? ` — ${name}` : ''}` : 'ok';
}

async function whatsappSend(
  config: Record<string, string>,
  secrets: Record<string, string>,
  to: string,
  body: string
): Promise<string> {
  const response = await fetchJson(`${waBase(config)}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secrets.token ?? ''}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'text',
      text: { preview_url: false, body },
    }),
  });
  const record = asRecord(response.body);
  const messages = Array.isArray(record?.messages) ? record.messages : [];
  const wamid = text(asRecord(messages[0])?.id);
  if (response.status !== 200 || !wamid) {
    throw new ProviderError('provider_error', waError(response.body) ?? `HTTP ${response.status}`);
  }
  return wamid;
}

/* ------------------------------------------------------------------ paymob */

const PAYMOB_BASE = 'https://accept.paymob.com';

async function paymobToken(secrets: Record<string, string>): Promise<string> {
  const response = await fetchJson(`${PAYMOB_BASE}/api/auth/tokens`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ api_key: secrets.api_key ?? '' }),
  });
  const token = text(asRecord(response.body)?.token);
  if (response.status !== 201 || !token) {
    throw new ProviderError(
      'provider_error',
      text(asRecord(response.body)?.message) || `Paymob رفض الـAPI key (HTTP ${response.status})`
    );
  }
  return token;
}

async function paymobTest(
  _config: Record<string, string>,
  secrets: Record<string, string>
): Promise<string> {
  await paymobToken(secrets);
  return 'ok';
}

interface InvoiceLike {
  id: string;
  number: string;
  buyer_name: string;
  total_minor: number;
  currency: string;
}

async function paymobCreateLink(
  config: Record<string, string>,
  secrets: Record<string, string>,
  invoice: InvoiceLike,
  reference: string
): Promise<{ url: string | null; providerOrderId: string | null }> {
  const token = await paymobToken(secrets);

  const order = await fetchJson(`${PAYMOB_BASE}/api/ecommerce/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      auth_token: token,
      delivery_needed: false,
      amount_cents: String(invoice.total_minor),
      currency: invoice.currency || 'EGP',
      merchant_order_id: reference,
      items: [],
    }),
  });
  const orderId = text(asRecord(order.body)?.id);
  if (!orderId) {
    throw new ProviderError('provider_error', `Paymob رفض إنشاء الطلب (HTTP ${order.status})`);
  }

  const parts = invoice.buyer_name.trim().split(/\s+/);
  const first = parts[0] ?? 'NA';
  const last = parts.slice(1).join(' ') || 'NA';

  const key = await fetchJson(`${PAYMOB_BASE}/api/acceptance/payment_keys`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      auth_token: token,
      amount_cents: String(invoice.total_minor),
      expiration: 3600,
      order_id: orderId,
      currency: invoice.currency || 'EGP',
      integration_id: Number(config.integration_id),
      billing_data: {
        first_name: first,
        last_name: last,
        phone_number: 'NA',
        email: 'NA',
        street: 'NA',
        building: 'NA',
        floor: 'NA',
        apartment: 'NA',
        city: 'NA',
        state: 'NA',
        country: 'EG',
        postal_code: 'NA',
        shipping_method: 'NA',
      },
    }),
  });
  const paymentToken = text(asRecord(key.body)?.token);
  if (!paymentToken) {
    throw new ProviderError('provider_error', `Paymob رفض مفتاح الدفع (HTTP ${key.status})`);
  }

  return {
    url: `${PAYMOB_BASE}/api/acceptance/iframes/${config.iframe_id}?payment_token=${paymentToken}`,
    providerOrderId: orderId,
  };
}

/** The documented field order for the transaction callback HMAC. */
function paymobHmacString(obj: Json): string {
  const source = asRecord(obj.source_data);
  const order = asRecord(obj.order);
  const parts = [
    obj.amount_cents,
    obj.created_at,
    obj.currency,
    obj.error_occured,
    obj.has_parent_transaction,
    obj.id,
    obj.integration_id,
    obj.is_3d_secure,
    obj.is_auth,
    obj.is_capture,
    obj.is_refunded,
    obj.is_standalone_payment,
    obj.is_voided,
    order?.id,
    obj.owner,
    obj.pending,
    source?.pan,
    source?.sub_type,
    source?.type,
    obj.success,
  ];
  return parts
    .map((part) => {
      if (part === null || part === undefined) return '';
      if (typeof part === 'boolean') return part ? 'true' : 'false';
      return String(part);
    })
    .join('');
}

/* ------------------------------------------------------------------- fawry */

function fawryBase(config: Record<string, string>): string {
  return config.environment === 'sandbox'
    ? 'https://atfawry.fawrystaging.com'
    : 'https://www.atfawry.com';
}

async function fawryTest(
  config: Record<string, string>,
  secrets: Record<string, string>
): Promise<string> {
  const reference = `RF-TEST-${Date.now()}`;
  const signature = await sha256Hex(
    `${config.merchant_code}${reference}${secrets.secure_key ?? ''}`
  );
  const response = await fetchJson(`${fawryBase(config)}/ECommerceWeb/Fawry/payments/status/v2`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      merchantCode: config.merchant_code,
      merchantRefNumber: reference,
      signature,
    }),
  });
  const body = asRecord(response.body);
  const statusCode = text(body?.statusCode);
  const description = text(body?.statusDescription);
  // A signature the gateway does not accept is a wrong secure key; a reference it has never
  // seen is a real answer from Fawry and proves the merchant code and key were accepted.
  if (statusCode === '200' || /not\s*found|no\s*order|invalid\s*reference/i.test(description)) {
    return description || 'ok';
  }
  if (description) throw new ProviderError('provider_error', `${statusCode}: ${description}`);
  throw new ProviderError('provider_error', `HTTP ${response.status}`);
}

async function fawryCreate(
  config: Record<string, string>,
  secrets: Record<string, string>,
  invoice: InvoiceLike,
  reference: string
): Promise<{ url: string | null; providerReference: string | null }> {
  const method = config.payment_method || 'PayAtFawry';
  const amount = (invoice.total_minor / 100).toFixed(2);
  const signature = await sha256Hex(
    `${config.merchant_code}${reference}${''}${method}${amount}${secrets.secure_key ?? ''}`
  );
  const response = await fetchJson(`${fawryBase(config)}/ECommerceWeb/Fawry/payments/charge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      merchantCode: config.merchant_code,
      merchantRefNum: reference,
      customerProfileId: '',
      customerName: invoice.buyer_name || 'Customer',
      customerMobile: '01000000000',
      customerEmail: 'customer@example.com',
      amount,
      currencyCode: invoice.currency || 'EGP',
      description: `Invoice ${invoice.number}`,
      paymentMethod: method,
      chargeItems: [
        {
          itemId: invoice.number,
          description: `Invoice ${invoice.number}`,
          price: amount,
          quantity: 1,
        },
      ],
      signature,
    }),
  });
  const body = asRecord(response.body);
  const statusCode = text(body?.statusCode);
  const providerReference = text(body?.referenceNumber) || null;
  const nextAction = asRecord(body?.nextAction);
  const url = text(nextAction?.redirectUrl) || null;
  if (statusCode && statusCode !== '200') {
    throw new ProviderError(
      'provider_error',
      `${statusCode}: ${text(body?.statusDescription) || 'Fawry رفض الطلب'}`
    );
  }
  if (!providerReference && !url) {
    throw new ProviderError('provider_error', `Fawry رجع رد غير مفهوم (HTTP ${response.status})`);
  }
  return { url, providerReference };
}

async function fawryNotificationOk(body: Json, secureKey: string): Promise<boolean> {
  const signature = text(body.signature);
  if (!signature) return false;
  const amount = (value: unknown): string => {
    const raw = typeof value === 'number' ? value.toFixed(2) : text(value);
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed.toFixed(2) : raw;
  };
  const message = [
    text(body.fawryRefNumber),
    text(body.merchantRefNumber) || text(body.merchantRefNum),
    amount(body.paymentAmount),
    amount(body.orderAmount),
    text(body.orderStatus),
    text(body.paymentMethod),
    text(body.paymentRefrenceNumber),
    secureKey,
  ].join('');
  return safeEqual(await sha256Hex(message), signature);
}

/* --------------------------------------------------------------------- eta */

function etaBases(config: Record<string, string>): { api: string; id: string } {
  const sandbox = config.environment === 'sandbox';
  return sandbox
    ? { api: 'https://api.preprod.invoicing.eta.gov.eg', id: 'https://id.preprod.eta.gov.eg' }
    : { api: 'https://api.invoicing.eta.gov.eg', id: 'https://id.eta.gov.eg' };
}

async function etaToken(
  config: Record<string, string>,
  secrets: Record<string, string>
): Promise<string> {
  const { id } = etaBases(config);
  const form = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: config.client_id ?? '',
    client_secret: secrets.client_secret ?? '',
  });
  const response = await fetchJson(`${id}/connect/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  });
  const token = text(asRecord(response.body)?.access_token);
  if (!token) {
    const error = asRecord(response.body);
    throw new ProviderError(
      'provider_error',
      text(error?.error_description) ||
        text(error?.error) ||
        `المصلحة رفضت الـClient ID أو الـSecret (HTTP ${response.status})`
    );
  }
  return token;
}

interface EtaInvoiceRow {
  id: string;
  number: string;
  issue_date: string;
  seller_name: string;
  seller_tax_number: string | null;
  seller_address: string | null;
  buyer_name: string;
  buyer_tax_number: string | null;
  buyer_address: string | null;
  subtotal_minor: number;
  discount_minor: number;
  vat_minor: number;
  vat_rate_bp: number;
  total_minor: number;
  notes: string | null;
  currency: string;
}

interface EtaLineRow {
  description: string;
  item_code: string | null;
  quantity_milli: number;
  unit_price_minor: number;
  line_total_minor: number;
  position: number;
}

function etaMissing(invoice: EtaInvoiceRow, lines: EtaLineRow[]): string[] {
  const missing: string[] = [];
  if (!invoice.seller_name.trim()) missing.push('seller_name');
  if (!(invoice.seller_tax_number ?? '').trim()) missing.push('seller_tax_number');
  if (!invoice.buyer_name.trim()) missing.push('buyer_name');
  if (!(invoice.buyer_tax_number ?? '').trim()) missing.push('buyer_tax_number');
  if (lines.length === 0) missing.push('lines');
  else if (lines.some((line) => !(line.item_code ?? '').trim())) missing.push('line_item_code');
  return missing;
}

function egp(minor: number): number {
  return Math.round(minor) / 100;
}

/**
 * The Tax Authority's invoice document (version 1.0), built from the stored row.
 *
 * `signatures` is deliberately absent: a document is only valid once it carries the
 * company's e-seal signature, and this function does not hold a certificate. The
 * submission is sent as built, and the authority's own rejection is what the screen shows.
 */
function buildEtaDocument(
  invoice: EtaInvoiceRow,
  lines: EtaLineRow[],
  config: Record<string, string>
): Json {
  const rate = invoice.vat_rate_bp / 100;
  const address = (value: string | null): Json => ({
    branchID: '0',
    country: 'EG',
    governate: value ?? '',
    regionCity: value ?? '',
    street: value ?? '',
    buildingNumber: '0',
  });

  return {
    issuer: {
      address: address(invoice.seller_address),
      type: 'B',
      id: invoice.seller_tax_number ?? '',
      name: invoice.seller_name,
    },
    receiver: {
      address: address(invoice.buyer_address),
      type: 'B',
      id: invoice.buyer_tax_number ?? '',
      name: invoice.buyer_name,
    },
    documentType: 'I',
    documentTypeVersion: '1.0',
    dateTimeIssued: `${invoice.issue_date}T00:00:00Z`,
    taxpayerActivityCode: config.activity_code || '4620',
    internalID: invoice.number,
    invoiceLines: lines.map((line) => {
      const quantity = line.quantity_milli / 1000;
      const unit = egp(line.unit_price_minor);
      const salesTotal = Math.round(quantity * unit * 100) / 100;
      const lineNet = egp(line.line_total_minor);
      const lineVat = Math.round(((lineNet * invoice.vat_rate_bp) / 10000) * 100) / 100;
      return {
        description: line.description,
        itemType: 'GS1',
        itemCode: line.item_code ?? '',
        unitType: 'EA',
        quantity,
        unitValue: { currencySold: invoice.currency || 'EGP', amountEGP: unit },
        salesTotal,
        discount: { rate: 0, amount: 0 },
        netTotal: lineNet,
        total: Math.round((lineNet + lineVat) * 100) / 100,
        itemsDiscount: 0,
        taxableItems: [{ taxType: 'T1', amount: lineVat, subType: 'V009', rate }],
      };
    }),
    totalDiscountAmount: egp(invoice.discount_minor),
    totalSalesAmount: egp(invoice.subtotal_minor),
    netAmount: egp(invoice.subtotal_minor - invoice.discount_minor),
    taxTotals: [{ taxType: 'T1', amount: egp(invoice.vat_minor), subType: 'V009', rate }],
    totalAmount: egp(invoice.total_minor),
    extraDiscountAmount: 0,
    totalItemsDiscountAmount: 0,
  };
}

/* -------------------------------------------------------------- accounting */

interface CustomerRow {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  tax_number: string | null;
  address: string | null;
}

async function daftraPost(
  config: Record<string, string>,
  secrets: Record<string, string>,
  path: string,
  body: unknown
): Promise<Json> {
  const subdomain = (config.subdomain ?? '')
    .replace(/^https?:\/\//, '')
    .replace(/\.daftara\.com.*$/, '');
  const response = await fetchJson(`https://${subdomain}.daftara.com/api2/${path}`, {
    method: 'POST',
    headers: {
      apikey: secrets.api_key ?? '',
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const record = asRecord(response.body);
  if (response.status >= 400 || text(record?.result) === 'failed') {
    throw new ProviderError(
      'provider_error',
      text(record?.message) || `دفترة رفضت الطلب (HTTP ${response.status})`
    );
  }
  return record ?? {};
}

async function qeedPost(
  config: Record<string, string>,
  secrets: Record<string, string>,
  path: string,
  body: unknown
): Promise<Json> {
  const base = (config.base_url ?? '').replace(/\/+$/, '');
  const suffix = path.startsWith('/') ? path : `/${path}`;
  const response = await fetchJson(`${base}${suffix}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secrets.api_key ?? ''}`,
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  if (response.status >= 400) {
    throw new ProviderError(
      'provider_error',
      `Qeed رد ${response.status}: ${response.raw.slice(0, 200)}`
    );
  }
  return asRecord(response.body) ?? {};
}

/* ----------------------------------------------------------------- actions */

async function handleList(session: Session): Promise<Response> {
  const rows = await rest(
    `tenant_integrations?select=*&tenant_id=eq.${session.tenantId}&order=provider.asc`
  );
  const states = (Array.isArray(rows) ? rows : [])
    .map((row) => asRecord(row))
    .filter((row): row is Json => row !== null)
    .map((row) => publicState(row as unknown as IntegrationRow));
  return json({ ok: true, integrations: states });
}

async function handleSave(session: Session, body: Json): Promise<Response> {
  if (!canManage(session))
    return fail('forbidden', 'saving a connection is the owner or admin', 403);
  const provider = toProvider(body.provider);
  if (!provider) return fail('bad_request', 'unknown provider');

  const config = strMap(body.config);
  const incoming = strMap(body.secrets);
  const existing = await getIntegration(session.tenantId, provider);
  const savedSecrets = existing ? await getSecrets(existing.id) : {};

  const missing = [
    ...REQUIRED_CONFIG[provider].filter((key) => (config[key] ?? '').trim() === ''),
    ...REQUIRED_SECRETS[provider].filter(
      (key) => (incoming[key] ?? '').trim() === '' && (savedSecrets[key] ?? '').trim() === ''
    ),
  ];
  if (missing.length > 0) {
    return json({ ok: false, code: 'bad_request', message: missing.join(', '), missing }, 400);
  }

  // A blank secret field means "keep what is saved": the screen never sends a key back.
  const secrets: Record<string, string> = { ...savedSecrets };
  const hints: Record<string, string> = { ...(existing?.secret_hints ?? {}) };
  for (const [key, value] of Object.entries(incoming)) {
    const trimmed = value.trim();
    if (trimmed === '') continue;
    secrets[key] = trimmed;
    hints[key] = mask(trimmed);
  }

  const row = await upsertIntegration(session.tenantId, provider, {
    config,
    secret_hints: hints,
    connected_by: session.userId,
  });
  await saveSecrets(row.id, session.tenantId, secrets);
  await logEvent(session.tenantId, row.id, 'connect', 'ok', 'keys saved', { provider });
  return json({ ok: true, integration: publicState(row) });
}

async function handleTest(session: Session, body: Json): Promise<Response> {
  if (!canManage(session))
    return fail('forbidden', 'testing a connection is the owner or admin', 403);
  const provider = toProvider(body.provider);
  if (!provider) return fail('bad_request', 'unknown provider');
  const row = await getIntegration(session.tenantId, provider);
  if (!row) return fail('not_connected', 'no keys saved for this provider', 409);
  const secrets = await getSecrets(row.id);

  try {
    let detail = 'ok';
    if (provider === 'whatsapp') detail = await whatsappTest(row.config, secrets);
    else if (provider === 'paymob') detail = await paymobTest(row.config, secrets);
    else if (provider === 'fawry') detail = await fawryTest(row.config, secrets);
    else if (provider === 'eta') {
      await etaToken(row.config, secrets);
      detail = 'token ok';
    } else if (provider === 'daftra') {
      const subdomain = (row.config.subdomain ?? '').replace(/\.daftara\.com.*$/, '');
      const probe = await fetchJson(`https://${subdomain}.daftara.com/api2/clients.json?limit=1`, {
        headers: { apikey: secrets.api_key ?? '', Accept: 'application/json' },
      });
      if (probe.status >= 400) {
        throw new ProviderError('provider_error', `دفترة رد ${probe.status} على قراءة العملاء`);
      }
      detail = 'clients readable';
    } else {
      const base = (row.config.base_url ?? '').replace(/\/+$/, '');
      const probe = await fetchJson(base, {
        headers: { Authorization: `Bearer ${secrets.api_key ?? ''}` },
      });
      detail = `HTTP ${probe.status}`;
      if (probe.status >= 400) {
        throw new ProviderError('provider_error', `Qeed رد ${probe.status} على العنوان المحفوظ`);
      }
    }

    await upsertIntegration(session.tenantId, provider, {
      status: 'connected',
      last_ok_at: new Date().toISOString(),
      last_error: null,
      last_error_at: null,
      connected_at: row.connected_at ?? new Date().toISOString(),
    });
    await logEvent(session.tenantId, row.id, 'test', 'ok', detail, { provider });
    return json({ ok: true, message: 'connected', detail });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'unknown error';
    await upsertIntegration(session.tenantId, provider, {
      status: 'error',
      last_error: message.slice(0, 800),
      last_error_at: new Date().toISOString(),
    });
    await logEvent(session.tenantId, row.id, 'test', 'error', message, { provider });
    return json({ ok: false, code: 'provider_error', message, detail: message }, 200);
  }
}

async function handleDisconnect(session: Session, body: Json): Promise<Response> {
  if (!canManage(session)) return fail('forbidden', 'disconnecting is the owner or admin', 403);
  const provider = toProvider(body.provider);
  if (!provider) return fail('bad_request', 'unknown provider');
  const row = await getIntegration(session.tenantId, provider);
  if (!row) return json({ ok: true });
  await deleteSecrets(row.id);
  await upsertIntegration(session.tenantId, provider, {
    status: 'not_connected',
    secret_hints: {},
    connected_at: null,
    last_error: null,
    last_error_at: null,
  });
  await logEvent(session.tenantId, row.id, 'disconnect', 'ok', 'keys deleted', { provider });
  return json({ ok: true });
}

async function handleEvents(session: Session): Promise<Response> {
  if (!canManage(session)) return fail('forbidden', 'the log is the owner and the admin', 403);
  const rows = await rest(
    `integration_events?select=id,kind,status,message,created_at,integration_id,tenant_integrations(provider)&tenant_id=eq.${session.tenantId}&order=created_at.desc&limit=30`
  );
  const events = (Array.isArray(rows) ? rows : [])
    .map((row) => asRecord(row))
    .filter((row): row is Json => row !== null)
    .map((row) => {
      const integration = asRecord(row.tenant_integrations);
      return {
        id: text(row.id),
        provider: text(integration?.provider) || null,
        kind: text(row.kind),
        status: text(row.status),
        message: row.message === null ? null : text(row.message),
        createdAt: text(row.created_at),
      };
    });
  return json({ ok: true, events });
}

const RECORD_TABLES: Record<string, { table: string; column: string; nameColumn: string }> = {
  lead: { table: 'leads', column: 'lead_id', nameColumn: 'name' },
  deal: { table: 'deals', column: 'deal_id', nameColumn: 'title' },
  contact: { table: 'contacts', column: 'contact_id', nameColumn: 'name' },
  company: { table: 'companies', column: 'company_id', nameColumn: 'name' },
  invoice: { table: 'invoices', column: 'invoice_id', nameColumn: 'number' },
};

async function handleWhatsAppSend(session: Session, body: Json): Promise<Response> {
  if (!canManage(session))
    return fail('forbidden', 'sending from the company number is the owner or admin', 403);
  const recordType = text(body.recordType);
  const recordId = text(body.recordId);
  const phone = text(body.phone);
  const message = text(body.body);
  const record = RECORD_TABLES[recordType];
  if (!record || !recordId || !phone || !message) return fail('bad_request', 'missing fields');

  const row = requireConnected(await getIntegration(session.tenantId, 'whatsapp'), 'whatsapp');
  const secrets = await getSecrets(row.id);

  const owner = await rest(
    `${record.table}?select=id,tenant_id&id=eq.${recordId}&tenant_id=eq.${session.tenantId}&limit=1`
  );
  if (!Array.isArray(owner) || owner.length === 0) return fail('bad_request', 'record not found');

  let wamid: string | null = null;
  let failure: string | null = null;
  try {
    wamid = await whatsappSend(row.config, secrets, phone, message);
  } catch (error) {
    failure = error instanceof Error ? error.message : 'unknown error';
  }

  const activityId = await logActivity(session, record.column, recordId, message, failure === null);

  await rest('whatsapp_messages', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({
      tenant_id: session.tenantId,
      integration_id: row.id,
      direction: 'outbound',
      status: failure ? 'failed' : 'sent',
      wamid,
      phone,
      body: message,
      error: failure,
      [record.column]: recordId,
      activity_id: activityId,
      created_by: session.userId,
    }),
  });

  await logEvent(session.tenantId, row.id, 'send', failure ? 'error' : 'ok', failure ?? wamid, {
    phone,
  });

  if (failure) return json({ ok: false, code: 'provider_error', message: failure }, 200);
  return json({ ok: true, wamid });
}

async function logActivity(
  session: Session,
  column: string,
  recordId: string,
  message: string,
  sent: boolean
): Promise<string | null> {
  if (column === 'invoice_id') return null;
  const rows = await rest('activities', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({
      tenant_id: session.tenantId,
      kind: 'whatsapp',
      subject: sent ? 'رسالة واتساب (API)' : 'رسالة واتساب فشلت',
      description: message.slice(0, 4000),
      priority: 'medium',
      completed_at: new Date().toISOString(),
      [column]: recordId,
    }),
  });
  const row = Array.isArray(rows) ? asRecord(rows[0]) : null;
  return row ? text(row.id) : null;
}

async function handleWhatsAppMessages(session: Session): Promise<Response> {
  const rows = await rest(
    `whatsapp_messages?select=*&tenant_id=eq.${session.tenantId}&order=created_at.desc&limit=30`
  );
  const messages = (Array.isArray(rows) ? rows : [])
    .map((row) => asRecord(row))
    .filter((row): row is Json => row !== null)
    .map((row) => {
      const links: Array<[string, string]> = [
        ['lead', 'lead_id'],
        ['deal', 'deal_id'],
        ['contact', 'contact_id'],
        ['company', 'company_id'],
        ['invoice', 'invoice_id'],
      ];
      const found = links.find(([, column]) => text(row[column]) !== '');
      return {
        id: text(row.id),
        direction: text(row.direction),
        status: text(row.status),
        wamid: row.wamid === null ? null : text(row.wamid),
        phone: text(row.phone),
        body: text(row.body),
        error: row.error === null ? null : text(row.error),
        recordType: found ? found[0] : null,
        recordId: found ? text(row[found[1]]) : null,
        createdAt: text(row.created_at),
      };
    });
  return json({ ok: true, messages });
}

interface InvoiceRow extends InvoiceLike {
  status: string;
  issue_date: string;
  seller_name: string;
  seller_tax_number: string | null;
  seller_address: string | null;
  buyer_tax_number: string | null;
  buyer_address: string | null;
  subtotal_minor: number;
  discount_minor: number;
  vat_minor: number;
  vat_rate_bp: number;
  notes: string | null;
}

async function loadInvoice(tenantId: string, invoiceId: string): Promise<InvoiceRow | null> {
  const rows = await rest(`invoices?select=*&id=eq.${invoiceId}&tenant_id=eq.${tenantId}&limit=1`);
  const row = Array.isArray(rows) ? asRecord(rows[0]) : null;
  if (!row) return null;
  return row as unknown as InvoiceRow;
}

async function handlePaymentLink(session: Session, body: Json): Promise<Response> {
  if (!canManage(session))
    return fail('forbidden', 'creating a payment link is the owner or admin', 403);
  const invoiceId = text(body.invoiceId);
  if (!invoiceId) return fail('bad_request', 'invoiceId is required');

  const invoice = await loadInvoice(session.tenantId, invoiceId);
  if (!invoice) return fail('bad_request', 'invoice not found');
  if (invoice.status === 'paid') return fail('bad_request', 'the invoice is already paid');

  const paymob = await getIntegration(session.tenantId, 'paymob');
  const fawry = await getIntegration(session.tenantId, 'fawry');
  const provider: Provider | null =
    paymob && paymob.status === 'connected'
      ? 'paymob'
      : fawry && fawry.status === 'connected'
        ? 'fawry'
        : null;
  if (!provider) return fail('not_connected', 'no payment gateway is connected', 409);

  const row = await getIntegration(session.tenantId, provider);
  if (!row) return fail('not_connected', 'no payment gateway is connected', 409);
  const secrets = await getSecrets(row.id);
  const reference = `RF${Date.now().toString(36).toUpperCase()}${Math.floor(Math.random() * 900 + 100)}`;

  try {
    const result =
      provider === 'paymob'
        ? await paymobCreateLink(row.config, secrets, invoice, reference)
        : await fawryCreate(row.config, secrets, invoice, reference);

    const inserted = await rest('payment_requests', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({
        tenant_id: session.tenantId,
        integration_id: row.id,
        invoice_id: invoice.id,
        provider,
        amount_minor: invoice.total_minor,
        currency: invoice.currency || 'EGP',
        reference,
        provider_order_id: provider === 'paymob' ? result.providerOrderId : null,
        provider_reference: provider === 'fawry' ? result.providerReference : null,
        checkout_url: result.url,
        method: provider,
        created_by: session.userId,
      }),
    });
    const created = Array.isArray(inserted) ? asRecord(inserted[0]) : null;
    await logEvent(session.tenantId, row.id, 'payment_link', 'ok', reference, { invoiceId });
    return json({
      ok: true,
      request: {
        id: text(created?.id),
        provider,
        status: 'created',
        invoiceId: invoice.id,
        invoiceNumber: invoice.number,
        amountMinor: invoice.total_minor,
        currency: invoice.currency || 'EGP',
        reference,
        checkoutUrl: result.url,
        providerReference: provider === 'fawry' ? result.providerReference : null,
        method: provider,
        failureReason: null,
        paidAt: null,
        createdAt: text(created?.created_at) || new Date().toISOString(),
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'unknown error';
    await logEvent(session.tenantId, row.id, 'payment_link', 'error', message, { invoiceId });
    return json({ ok: false, code: 'provider_error', message }, 200);
  }
}

async function handlePayments(session: Session): Promise<Response> {
  const rows = await rest(
    `payment_requests?select=*,invoices(number)&tenant_id=eq.${session.tenantId}&order=created_at.desc&limit=30`
  );
  const requests = (Array.isArray(rows) ? rows : [])
    .map((row) => asRecord(row))
    .filter((row): row is Json => row !== null)
    .map((row) => ({
      id: text(row.id),
      provider: text(row.provider),
      status: text(row.status),
      invoiceId: text(row.invoice_id),
      invoiceNumber: text(asRecord(row.invoices)?.number) || null,
      amountMinor: Number(row.amount_minor ?? 0),
      currency: text(row.currency),
      reference: text(row.reference),
      checkoutUrl: row.checkout_url === null ? null : text(row.checkout_url),
      providerReference: row.provider_reference === null ? null : text(row.provider_reference),
      method: row.method === null ? null : text(row.method),
      failureReason: row.failure_reason === null ? null : text(row.failure_reason),
      paidAt: row.paid_at === null ? null : text(row.paid_at),
      createdAt: text(row.created_at),
    }));
  return json({ ok: true, requests });
}

async function handleEtaSubmit(session: Session, body: Json): Promise<Response> {
  if (!canManage(session))
    return fail('forbidden', 'submitting a document is the owner or admin', 403);
  const invoiceId = text(body.invoiceId);
  if (!invoiceId) return fail('bad_request', 'invoiceId is required');

  const row = requireConnected(await getIntegration(session.tenantId, 'eta'), 'eta');
  const secrets = await getSecrets(row.id);
  const invoice = await loadInvoice(session.tenantId, invoiceId);
  if (!invoice) return fail('bad_request', 'invoice not found');

  const lineRows = await rest(
    `invoice_lines?select=*&invoice_id=eq.${invoiceId}&tenant_id=eq.${session.tenantId}&order=position.asc`
  );
  const lines = (Array.isArray(lineRows) ? lineRows : [])
    .map((line) => asRecord(line))
    .filter((line): line is Json => line !== null)
    .map((line) => line as unknown as EtaLineRow);

  const missing = etaMissing(invoice, lines);
  if (missing.length > 0) {
    return json(
      { ok: false, code: 'bad_request', message: 'missing invoice fields', missing },
      200
    );
  }

  const document = buildEtaDocument(invoice, lines, row.config);
  try {
    const token = await etaToken(row.config, secrets);
    const { api } = etaBases(row.config);
    const response = await fetchJson(`${api}/api/v1.0/documentsubmissions/`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ documents: [document] }),
    });

    const payload = asRecord(response.body) ?? {};
    const accepted = Array.isArray(payload.acceptedDocuments) ? payload.acceptedDocuments : [];
    const rejected = Array.isArray(payload.rejectedDocuments) ? payload.rejectedDocuments : [];
    const acceptedDoc = asRecord(accepted[0]);
    const rejectedDoc = asRecord(rejected[0]);

    const errors: string[] = [];
    const errorList = asRecord(rejectedDoc?.validationResults)?.error;
    if (Array.isArray(errorList)) {
      for (const item of errorList) {
        const entry = asRecord(item);
        const code = text(entry?.code);
        const message = text(entry?.message);
        if (code || message) errors.push(`${code}${code && message ? ': ' : ''}${message}`);
      }
    }
    if (errors.length === 0 && response.status >= 400) errors.push(`HTTP ${response.status}`);

    const status = acceptedDoc ? 'accepted' : rejectedDoc ? 'rejected' : 'failed';
    const etaUuid = text(acceptedDoc?.uuid) || null;
    const etaLongId = text(acceptedDoc?.longId) || null;
    const submissionId = text(payload.submissionId) || null;

    const inserted = await rest('eta_documents?on_conflict=invoice_id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
      body: JSON.stringify({
        tenant_id: session.tenantId,
        integration_id: row.id,
        invoice_id: invoice.id,
        status,
        submission_id: submissionId,
        eta_uuid: etaUuid,
        eta_long_id: etaLongId,
        qr: null,
        errors: errors.length > 0 ? errors : null,
        submitted_at: new Date().toISOString(),
        accepted_at: status === 'accepted' ? new Date().toISOString() : null,
      }),
    });

    await rest(`invoices?id=eq.${invoice.id}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({
        eta_status:
          status === 'accepted' ? 'accepted' : status === 'rejected' ? 'rejected' : 'sent',
        eta_uuid: etaUuid,
        eta_submitted_at: new Date().toISOString(),
      }),
    });

    await logEvent(
      session.tenantId,
      row.id,
      'eta_submit',
      status === 'accepted' ? 'ok' : 'error',
      errors[0] ?? status,
      {
        invoiceId,
        submissionId,
      }
    );

    const saved = Array.isArray(inserted) ? asRecord(inserted[0]) : null;
    return json({
      ok: status === 'accepted',
      code: status === 'accepted' ? undefined : 'provider_error',
      message: errors[0] ?? null,
      document: {
        id: text(saved?.id),
        invoiceId: invoice.id,
        invoiceNumber: invoice.number,
        status,
        submissionId,
        etaUuid,
        etaLongId,
        qr: null,
        errors,
        submittedAt: text(saved?.submitted_at) || new Date().toISOString(),
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'unknown error';
    await logEvent(session.tenantId, row.id, 'eta_submit', 'error', message, { invoiceId });
    return json({ ok: false, code: 'provider_error', message }, 200);
  }
}

async function handleEtaDocuments(session: Session): Promise<Response> {
  const rows = await rest(
    `eta_documents?select=*,invoices(number)&tenant_id=eq.${session.tenantId}&order=submitted_at.desc&limit=30`
  );
  const documents = (Array.isArray(rows) ? rows : [])
    .map((row) => asRecord(row))
    .filter((row): row is Json => row !== null)
    .map((row) => ({
      id: text(row.id),
      invoiceId: text(row.invoice_id),
      invoiceNumber: text(asRecord(row.invoices)?.number) || null,
      status: text(row.status),
      submissionId: row.submission_id === null ? null : text(row.submission_id),
      etaUuid: row.eta_uuid === null ? null : text(row.eta_uuid),
      etaLongId: row.eta_long_id === null ? null : text(row.eta_long_id),
      qr: row.qr === null ? null : text(row.qr),
      errors: Array.isArray(row.errors) ? row.errors.map((item) => String(item)) : [],
      submittedAt: text(row.submitted_at),
    }));
  return json({ ok: true, documents });
}

async function handleAccountingPush(session: Session, body: Json): Promise<Response> {
  if (!canManage(session)) return fail('forbidden', 'the export is the owner or admin', 403);
  const provider = text(body.provider);
  if (provider !== 'daftra' && provider !== 'qeed') return fail('bad_request', 'unknown provider');
  const kinds = Array.isArray(body.kinds) ? body.kinds.map((item) => text(item)) : [];
  if (kinds.length === 0) return fail('bad_request', 'choose at least one kind');

  const row = requireConnected(await getIntegration(session.tenantId, provider), provider);
  const secrets = await getSecrets(row.id);
  const post = provider === 'daftra' ? daftraPost : qeedPost;
  const paths =
    provider === 'daftra'
      ? { customers: 'clients.json', invoices: 'invoices.json', payments: 'invoice_payments.json' }
      : {
          customers: row.config.customers_path || '/customers',
          invoices: row.config.invoices_path || '/invoices',
          payments: row.config.payments_path || '/payments',
        };

  const pushed: Record<string, number> = {};
  const failures: string[] = [];

  try {
    if (kinds.includes('customers')) {
      const rows = await rest(
        `companies?select=id,name,phone,tax_number,address&tenant_id=eq.${session.tenantId}&limit=50`
      );
      let count = 0;
      for (const item of Array.isArray(rows) ? rows : []) {
        const customer = asRecord(item) as unknown as CustomerRow;
        try {
          await post(row.config, secrets, paths.customers, {
            Client: {
              business_name: customer.name,
              phone1: customer.phone ?? '',
              tax_number: customer.tax_number ?? '',
              address1: customer.address ?? '',
            },
          });
          count += 1;
        } catch (error) {
          failures.push(`${customer.name}: ${error instanceof Error ? error.message : 'error'}`);
        }
      }
      pushed.customers = count;
    }

    if (kinds.includes('invoices') || kinds.includes('payments')) {
      const invoiceRows = await rest(
        `invoices?select=*&tenant_id=eq.${session.tenantId}&status=in.(sent,paid)&order=issue_date.desc&limit=20`
      );
      let count = 0;
      for (const item of Array.isArray(invoiceRows) ? invoiceRows : []) {
        const invoice = asRecord(item) as unknown as InvoiceRow;
        try {
          const lineRows = await rest(
            `invoice_lines?select=*&invoice_id=eq.${invoice.id}&order=position.asc`
          );
          const lines = (Array.isArray(lineRows) ? lineRows : [])
            .map((line) => asRecord(line))
            .filter((line): line is Json => line !== null);
          await post(row.config, secrets, paths.invoices, {
            Invoice: {
              no: invoice.number,
              date: invoice.issue_date,
              client_name: invoice.buyer_name,
              notes: invoice.notes ?? '',
              items: lines.map((line) => ({
                item: text(line.description),
                description: text(line.description),
                unit_price: egp(Number(line.unit_price_minor ?? 0)),
                quantity: Number(line.quantity_milli ?? 0) / 1000,
              })),
            },
          });
          count += 1;
          if (kinds.includes('payments') && invoice.status === 'paid') {
            await post(row.config, secrets, paths.payments, {
              InvoicePayment: {
                invoice_number: invoice.number,
                amount: egp(invoice.total_minor),
                payment_method: 'cash',
              },
            });
            pushed.payments = (pushed.payments ?? 0) + 1;
          }
        } catch (error) {
          failures.push(`${invoice.number}: ${error instanceof Error ? error.message : 'error'}`);
        }
      }
      if (kinds.includes('invoices')) pushed.invoices = count;
    }

    await logEvent(
      session.tenantId,
      row.id,
      'accounting_push',
      failures.length > 0 ? 'error' : 'ok',
      failures[0] ?? JSON.stringify(pushed),
      { provider, kinds }
    );
    return json({
      ok: failures.length === 0,
      pushed,
      message: failures[0] ?? null,
      code: failures.length > 0 ? 'provider_error' : undefined,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'unknown error';
    await logEvent(session.tenantId, row.id, 'accounting_push', 'error', message, { provider });
    return json({ ok: false, code: 'provider_error', message }, 200);
  }
}

/* ---------------------------------------------------------------- webhooks */

async function findWhatsAppIntegration(phoneNumberId: string): Promise<IntegrationRow | null> {
  const rows = await rest(
    `tenant_integrations?select=*&provider=eq.whatsapp&config->>phone_number_id=eq.${encodeURIComponent(phoneNumberId)}&limit=1`
  );
  const row = Array.isArray(rows) ? asRecord(rows[0]) : null;
  if (!row) return null;
  return {
    id: text(row.id),
    tenant_id: text(row.tenant_id),
    provider: 'whatsapp',
    status: text(row.status),
    config: strMap(row.config),
    secret_hints: strMap(row.secret_hints),
    last_error: row.last_error === null ? null : text(row.last_error),
    last_error_at: null,
    last_ok_at: null,
    connected_at: null,
  };
}

async function whatsappHandshake(url: URL): Promise<Response> {
  const token = url.searchParams.get('hub.verify_token') ?? '';
  const challenge = url.searchParams.get('hub.challenge') ?? '';
  const rows = await rest(`tenant_integrations?select=config&provider=eq.whatsapp`);
  for (const item of Array.isArray(rows) ? rows : []) {
    const config = strMap(asRecord(item)?.config);
    if (config.verify_token && safeEqual(config.verify_token, token)) {
      return new Response(challenge, { status: 200, headers: { 'Content-Type': 'text/plain' } });
    }
  }
  return new Response('forbidden', { status: 403 });
}

async function whatsappInbound(request: Request): Promise<Response> {
  const raw = await request.text();
  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return new Response('bad request', { status: 400 });
  }
  const body = asRecord(payload) ?? {};
  const entries = Array.isArray(body.entry) ? body.entry : [];
  const signature = request.headers.get('X-Hub-Signature-256') ?? '';

  for (const entry of entries) {
    const changes = Array.isArray(asRecord(entry)?.changes)
      ? (asRecord(entry)?.changes as unknown[])
      : [];
    for (const change of changes) {
      const value = asRecord(asRecord(change)?.value);
      if (!value) continue;
      const metadata = asRecord(value.metadata);
      const phoneNumberId = text(metadata?.phone_number_id);
      if (!phoneNumberId) continue;
      const integration = await findWhatsAppIntegration(phoneNumberId);
      if (!integration) continue;

      const secrets = await getSecrets(integration.id);
      // Fail closed: an integration saved without an app secret must not accept
      // unsigned webhook traffic. Meta signs every delivery, so a missing secret
      // or a missing/wrong signature is a refusal, never a pass.
      if (!secrets.app_secret) {
        await logEvent(
          integration.tenant_id,
          integration.id,
          'webhook',
          'error',
          'missing app_secret'
        );
        return new Response('forbidden', { status: 403 });
      }
      const expected = `sha256=${await hmacHex(secrets.app_secret, raw, 'SHA-256')}`;
      if (!signature || !safeEqual(expected, signature)) {
        await logEvent(integration.tenant_id, integration.id, 'webhook', 'error', 'bad signature');
        return new Response('forbidden', { status: 403 });
      }

      const messages = Array.isArray(value.messages) ? value.messages : [];
      for (const item of messages) {
        const message = asRecord(item);
        const wamid = text(message?.id);
        const from = text(message?.from);
        const type = text(message?.type);
        const textBody = text(asRecord(message?.text)?.body);
        const body4000 = (type === 'text' ? textBody : `[${type}]`).slice(0, 4000);
        if (!wamid || !from) continue;

        const existing = await rest(
          `whatsapp_messages?select=id&tenant_id=eq.${integration.tenant_id}&wamid=eq.${encodeURIComponent(wamid)}&limit=1`
        );
        if (Array.isArray(existing) && existing.length > 0) continue;

        const phone = from.startsWith('+') ? from : `+${from}`;
        const activity = await rest('activities', {
          method: 'POST',
          headers: { Prefer: 'return=representation' },
          body: JSON.stringify({
            tenant_id: integration.tenant_id,
            kind: 'whatsapp',
            subject: 'رسالة واتساب واردة',
            description: body4000,
            priority: 'high',
            due_at: null,
            completed_at: new Date().toISOString(),
          }),
        });
        const activityRow = Array.isArray(activity) ? asRecord(activity[0]) : null;

        await rest('whatsapp_messages', {
          method: 'POST',
          headers: { Prefer: 'return=minimal' },
          body: JSON.stringify({
            tenant_id: integration.tenant_id,
            integration_id: integration.id,
            direction: 'inbound',
            status: 'received',
            wamid,
            phone,
            body: body4000,
            activity_id: activityRow ? text(activityRow.id) : null,
          }),
        });
        await logEvent(integration.tenant_id, integration.id, 'receive', 'ok', phone, { wamid });
      }
    }
  }
  return json({ ok: true });
}

async function paymobCallback(request: Request, url: URL): Promise<Response> {
  const raw = await request.text();
  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return new Response('bad request', { status: 400 });
  }
  const obj = asRecord(asRecord(payload)?.obj);
  if (!obj) return new Response('bad request', { status: 400 });
  const order = asRecord(obj.order);
  const reference = text(order?.merchant_order_id);
  if (!reference) return new Response('bad request', { status: 400 });

  const rows = await rest(
    `payment_requests?select=*,tenant_integrations(id,provider)&reference=eq.${encodeURIComponent(reference)}&limit=1`
  );
  const payment = Array.isArray(rows) ? asRecord(rows[0]) : null;
  if (!payment) return new Response('not found', { status: 404 });
  const integrationId = text(asRecord(payment.tenant_integrations)?.id);
  const secrets = await getSecrets(integrationId);
  const hmac = url.searchParams.get('hmac') ?? '';
  const expected = await hmacHex(secrets.hmac_secret ?? '', paymobHmacString(obj), 'SHA-512');
  if (!hmac || !safeEqual(expected, hmac)) {
    await logEvent(
      text(payment.tenant_id),
      integrationId,
      'payment_callback',
      'error',
      'bad hmac',
      {
        reference,
      }
    );
    return new Response('forbidden', { status: 403 });
  }

  const success = obj.success === true;
  await rest(`payment_requests?id=eq.${text(payment.id)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({
      status: success ? 'paid' : 'failed',
      paid_at: success ? new Date().toISOString() : null,
      provider_reference: text(obj.id) || null,
      method: text(asRecord(obj.source_data)?.sub_type) || text(obj.source_data === null ? '' : ''),
      failure_reason: success ? null : text(obj.data_message) || 'the gateway reported a failure',
    }),
  });

  if (success) {
    await rest(`invoices?id=eq.${text(payment.invoice_id)}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ status: 'paid', paid_at: new Date().toISOString() }),
    });
  }
  await logEvent(
    text(payment.tenant_id),
    integrationId,
    'payment_callback',
    success ? 'ok' : 'error',
    reference,
    {
      provider: 'paymob',
    }
  );
  return json({ ok: true });
}

async function fawryCallback(request: Request): Promise<Response> {
  const raw = await request.text();
  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return new Response('bad request', { status: 400 });
  }
  const body = asRecord(payload) ?? {};
  const reference = text(body.merchantRefNumber) || text(body.merchantRefNum);
  if (!reference) return new Response('bad request', { status: 400 });

  const rows = await rest(
    `payment_requests?select=*,tenant_integrations(id)&reference=eq.${encodeURIComponent(reference)}&limit=1`
  );
  const payment = Array.isArray(rows) ? asRecord(rows[0]) : null;
  if (!payment) return new Response('not found', { status: 404 });
  const integrationId = text(asRecord(payment.tenant_integrations)?.id);
  const secrets = await getSecrets(integrationId);
  const ok = await fawryNotificationOk(body, secrets.secure_key ?? '');
  if (!ok) {
    await logEvent(
      text(payment.tenant_id),
      integrationId,
      'payment_callback',
      'error',
      'bad signature',
      {
        reference,
      }
    );
    return new Response('forbidden', { status: 403 });
  }

  const status = text(body.orderStatus).toUpperCase();
  const paid = status === 'PAID';
  await rest(`payment_requests?id=eq.${text(payment.id)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({
      status: paid ? 'paid' : status === 'CANCELED' ? 'canceled' : 'failed',
      paid_at: paid ? new Date().toISOString() : null,
      provider_reference: text(body.fawryRefNumber) || null,
      method: text(body.paymentMethod) || null,
      failure_reason: paid ? null : text(body.orderStatus),
    }),
  });
  if (paid) {
    await rest(`invoices?id=eq.${text(payment.invoice_id)}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ status: 'paid', paid_at: new Date().toISOString() }),
    });
  }
  await logEvent(
    text(payment.tenant_id),
    integrationId,
    'payment_callback',
    paid ? 'ok' : 'ignored',
    status,
    {
      provider: 'fawry',
    }
  );
  return json({ ok: true });
}

async function handleWebhook(request: Request, url: URL): Promise<Response> {
  const kind = url.searchParams.get('webhook');
  if (kind === 'whatsapp') {
    if (request.method === 'GET') return whatsappHandshake(url);
    return whatsappInbound(request);
  }
  if (kind === 'paymob' && request.method === 'POST') return paymobCallback(request, url);
  if (kind === 'fawry' && request.method === 'POST') return fawryCallback(request);
  return new Response('not found', { status: 404 });
}

/* ------------------------------------------------------------------ router */

runtime.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });

  const url = new URL(request.url);
  if (url.searchParams.has('webhook')) {
    try {
      return await handleWebhook(request, url);
    } catch {
      return new Response('error', { status: 500 });
    }
  }

  if (request.method !== 'POST') return fail('bad_request', 'POST only', 405);

  let session: Session | null;
  try {
    session = await currentSession(request);
  } catch {
    session = null;
  }
  if (!session) return fail('unauthorized', 'a signed-in member is required', 401);

  let body: Json;
  try {
    body = asRecord(await request.json()) ?? {};
  } catch {
    body = {};
  }
  const action = text(body.action);

  try {
    switch (action) {
      case 'list':
        return await handleList(session);
      case 'save':
        return await handleSave(session, body);
      case 'test':
        return await handleTest(session, body);
      case 'disconnect':
        return await handleDisconnect(session, body);
      case 'events':
        return await handleEvents(session);
      case 'whatsapp_send':
        return await handleWhatsAppSend(session, body);
      case 'whatsapp_messages':
        return await handleWhatsAppMessages(session);
      case 'payment_link':
        return await handlePaymentLink(session, body);
      case 'payments':
        return await handlePayments(session);
      case 'eta_submit':
        return await handleEtaSubmit(session, body);
      case 'eta_documents':
        return await handleEtaDocuments(session);
      case 'accounting_push':
        return await handleAccountingPush(session, body);
      default:
        return fail('bad_request', 'unknown action', 400);
    }
  } catch (error) {
    if (error instanceof ProviderError) {
      return fail(error.code, error.message, error.code === 'not_connected' ? 409 : 400);
    }
    const message = error instanceof Error ? error.message : 'unknown error';
    return fail('provider_error', message, 500);
  }
});
