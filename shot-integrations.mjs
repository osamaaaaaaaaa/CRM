import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

/**
 * Screenshots for the integrations slice. The Supabase REST layer and the
 * `integrations` function are mocked so the shots show fixed, realistic states; the
 * sign-in is a real session and the components are the shipped code.
 *
 * It also measures the page width at 390, 360 and 320 so "no horizontal scroll" is
 * checked rather than assumed.
 */

const BASE = process.env.SHOT_BASE ?? 'http://127.0.0.1:4173';
const OUT = '/downloads/integrations-shots';
mkdirSync(OUT, { recursive: true });

const TENANT = '66fa35c1-2926-4d7f-a5d7-0c9370c5efcc';
const USER = '67ed5e84-cf01-4d89-8a97-8244ffba5da0';
const now = new Date().toISOString();

const TENANT_ROW = {
  id: TENANT,
  name: 'روافد للتطوير العقاري',
  slug: 'rawafed',
  status: 'active',
  business_type: 'real_estate',
  enabled_modules: [
    'reports',
    'forecast',
    'leads',
    'deals',
    'quotations',
    'invoices',
    'collections',
    'automation',
    'custom_fields',
    'email',
    'projects',
    'units',
    'reservations',
    'brokers',
    'visits',
  ],
  phone: '+201001234567',
  city: 'cairo',
  address: 'التجمع الخامس',
  tax_number: '700123456',
  commercial_register: null,
  industry: null,
  logo_path: null,
  created_at: '2026-12-01T09:00:00+02:00',
  updated_at: '2026-12-01T09:00:00+02:00',
};

const INTEGRATIONS = [
  {
    provider: 'whatsapp',
    status: 'connected',
    config: {
      phone_number_id: '123456789012345',
      waba_id: '987654321098765',
      api_version: 'v23.0',
      verify_token: 'rawafed-hook',
    },
    secretHints: { token: '…a1b2', app_secret: '…7f3c' },
    lastError: null,
    lastErrorAt: null,
    lastOkAt: now,
    connectedAt: '2026-12-16T10:20:00+02:00',
  },
  {
    provider: 'paymob',
    status: 'connected',
    config: { integration_id: '4102123', iframe_id: '812345' },
    secretHints: { api_key: '…c3d4', hmac_secret: '…9f8e' },
    lastError: null,
    lastErrorAt: null,
    lastOkAt: now,
    connectedAt: '2026-12-16T11:05:00+02:00',
  },
  {
    provider: 'fawry',
    status: 'error',
    config: {
      merchant_code: '1tSa6uxz2nTwlaAmt38enA==',
      environment: 'sandbox',
      payment_method: 'PayAtFawry',
    },
    secretHints: { secure_key: '…44aa' },
    lastError: '9932: Invalid signature — راجع الـSecure key',
    lastErrorAt: now,
    lastOkAt: null,
    connectedAt: null,
  },
  {
    provider: 'eta',
    status: 'connected',
    config: {
      client_id: 'eta-client-9f21',
      tax_registration_number: '700123456',
      environment: 'production',
      activity_code: '4620',
    },
    secretHints: { client_secret: '…5b61' },
    lastError: null,
    lastErrorAt: null,
    lastOkAt: now,
    connectedAt: '2026-12-16T12:00:00+02:00',
  },
  {
    provider: 'daftra',
    status: 'not_connected',
    config: {},
    secretHints: {},
    lastError: null,
    lastErrorAt: null,
    lastOkAt: null,
    connectedAt: null,
  },
  {
    provider: 'qeed',
    status: 'not_connected',
    config: {},
    secretHints: {},
    lastError: null,
    lastErrorAt: null,
    lastOkAt: null,
    connectedAt: null,
  },
];

const EVENTS = [
  {
    id: '1',
    provider: 'whatsapp',
    kind: 'send',
    status: 'ok',
    message: 'wamid.HBgLMjAxMDAwMDAwMDAx',
    createdAt: now,
  },
  {
    id: '2',
    provider: 'paymob',
    kind: 'payment_callback',
    status: 'ok',
    message: 'RFM1K8X2Q4',
    createdAt: now,
  },
  {
    id: '3',
    provider: 'fawry',
    kind: 'test',
    status: 'error',
    message: '9932: Invalid signature',
    createdAt: now,
  },
  {
    id: '4',
    provider: 'eta',
    kind: 'eta_submit',
    status: 'error',
    message: 'Invalid signature on document',
    createdAt: now,
  },
];

const MESSAGES = [
  {
    id: 'm1',
    direction: 'outbound',
    status: 'delivered',
    wamid: 'wamid.1',
    phone: '+201012345678',
    body: 'أهلاً أستاذ أحمد، عرض السعر بتاع وحدات التجمع جاهز، بعتهولك على الإيميل كمان.',
    error: null,
    recordType: 'lead',
    recordId: 'lead-1',
    createdAt: now,
  },
  {
    id: 'm2',
    direction: 'inbound',
    status: 'received',
    wamid: 'wamid.2',
    phone: '+201012345678',
    body: 'تمام، هبص عليه وأرد عليك.',
    error: null,
    recordType: 'lead',
    recordId: 'lead-1',
    createdAt: now,
  },
];

const PAYMENTS = [
  {
    id: 'p1',
    provider: 'paymob',
    status: 'paid',
    invoiceId: 'inv-1',
    invoiceNumber: 'INV-2026-0041',
    amountMinor: 25000000,
    currency: 'EGP',
    reference: 'RFM1K8X2Q4',
    checkoutUrl: 'https://accept.paymob.com/api/acceptance/iframes/812345?payment_token=abc',
    providerReference: '9021884',
    method: 'card',
    failureReason: null,
    paidAt: now,
    createdAt: now,
  },
  {
    id: 'p2',
    provider: 'paymob',
    status: 'created',
    invoiceId: 'inv-2',
    invoiceNumber: 'INV-2026-0042',
    amountMinor: 48000000,
    currency: 'EGP',
    reference: 'RFM1K9AA71',
    checkoutUrl: 'https://accept.paymob.com/api/acceptance/iframes/812345?payment_token=def',
    providerReference: null,
    method: 'paymob',
    failureReason: null,
    paidAt: null,
    createdAt: now,
  },
];

const ETA_DOCS = [
  {
    id: 'e1',
    invoiceId: 'inv-1',
    invoiceNumber: 'INV-2026-0041',
    status: 'rejected',
    submissionId: 'SUB-9981',
    etaUuid: null,
    etaLongId: null,
    qr: null,
    errors: ['Invalid signature: the document is not signed with a valid e-seal'],
    submittedAt: now,
  },
];

const INVOICES = [
  {
    id: 'inv-1',
    tenant_id: TENANT,
    created_by: USER,
    number: 'INV-2026-0041',
    serial_year: 2026,
    serial_no: 41,
    status: 'sent',
    issue_date: '2026-12-10',
    due_date: '2026-12-25',
    company_id: null,
    contact_id: null,
    deal_id: null,
    currency: 'EGP',
    seller_name: 'روافد للتطوير العقاري',
    seller_tax_number: '700123456',
    seller_address: 'التجمع الخامس',
    buyer_name: 'أحمد سمير',
    buyer_tax_number: '700987654',
    buyer_address: 'مدينة نصر',
    subtotal_minor: 21929825,
    discount_minor: 0,
    vat_rate_bp: 1400,
    vat_minor: 3070175,
    total_minor: 25000000,
    paid_at: null,
    notes: null,
    eta_uuid: null,
    eta_status: 'not_sent',
    eta_submitted_at: null,
    owner_id: null,
    created_at: now,
    updated_at: now,
  },
  {
    id: 'inv-2',
    tenant_id: TENANT,
    created_by: USER,
    number: 'INV-2026-0042',
    serial_year: 2026,
    serial_no: 42,
    status: 'sent',
    issue_date: '2026-12-12',
    due_date: '2026-12-28',
    company_id: null,
    contact_id: null,
    deal_id: null,
    currency: 'EGP',
    seller_name: 'روافد للتطوير العقاري',
    seller_tax_number: '700123456',
    seller_address: 'التجمع الخامس',
    buyer_name: 'شركة النور',
    buyer_tax_number: '700555111',
    buyer_address: 'المعادي',
    subtotal_minor: 42105263,
    discount_minor: 0,
    vat_rate_bp: 1400,
    vat_minor: 5894737,
    total_minor: 48000000,
    paid_at: null,
    notes: null,
    eta_uuid: null,
    eta_status: 'not_sent',
    eta_submitted_at: null,
    owner_id: null,
    created_at: now,
    updated_at: now,
  },
];

const LEADS = [
  {
    id: 'lead-1',
    tenant_id: TENANT,
    created_by: USER,
    owner_id: null,
    name: 'أحمد سمير',
    company_name: 'النور للتوريدات',
    job_title: 'مدير المشتريات',
    phone: '01012345678',
    whatsapp: null,
    email: 'ahmed.samir@example.com',
    city: 'cairo',
    source: 'whatsapp',
    status: 'contacted',
    priority: 'high',
    amount_minor: 2500000,
    currency: 'EGP',
    next_follow_up_at: null,
    lost_reason: null,
    notes: null,
    converted_contact_id: null,
    created_at: now,
    updated_at: now,
  },
];

const TABLE_ROWS = {
  tenants: [TENANT_ROW],
  invoices: INVOICES,
  invoice_lines: [],
  leads: LEADS,
  deals: [],
  contacts: [],
  companies: [],
  activities: [],
  pipeline_stages: [],
};

function json(route, body, status = 200) {
  return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
}

async function mockRest(route) {
  const request = route.request();
  const url = new URL(request.url());
  const parts = url.pathname.split('/');
  const rpcIndex = parts.indexOf('rpc');
  if (rpcIndex >= 0) return json(route, null);

  const table = parts[parts.length - 1];
  if (request.method() !== 'GET') return json(route, { id: `created-${table}` }, 201);

  const filters = [...url.searchParams.entries()]
    .filter(([, value]) => value.startsWith('eq.'))
    .map(([key, value]) => [key, value.slice(3)]);
  const rows = (TABLE_ROWS[table] ?? []).filter((row) =>
    filters.every(([key, value]) => String(row[key]) === value)
  );
  const accept = request.headers()['accept'] ?? '';
  if (accept.includes('pgrst.object')) return json(route, rows[0] ?? null);
  return json(route, rows);
}

async function mockIntegrations(route) {
  const body = JSON.parse(route.request().postData() ?? '{}');
  const action = body.action ?? '';
  if (action === 'list') return json(route, { ok: true, integrations: INTEGRATIONS });
  if (action === 'events') return json(route, { ok: true, events: EVENTS });
  if (action === 'whatsapp_messages') return json(route, { ok: true, messages: MESSAGES });
  if (action === 'payments') return json(route, { ok: true, requests: PAYMENTS });
  if (action === 'eta_documents') return json(route, { ok: true, documents: ETA_DOCS });
  if (action === 'test')
    return json(route, { ok: true, message: 'connected', detail: '0100 000 0000 — Rawafed' });
  return json(route, { ok: true });
}

async function prepare(browser, viewport) {
  const context = await browser.newContext({ viewport, locale: 'ar-EG' });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  await page.route('**/rest/v1/**', mockRest);
  await page.route('**/functions/v1/integrations', mockIntegrations);

  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await page
    .locator('input[type=email]')
    .fill(process.env.CRM_EMAIL ?? 'crmtest1797339774064@example.com');
  await page.locator('input[type=password]').fill(process.env.CRM_PASSWORD ?? 'TestPass123!');
  await page.getByRole('button', { name: 'دخول' }).click();
  await page.waitForURL('**/overview', { timeout: 30_000 });
  return { context, page, consoleErrors };
}

async function shot(page, name, fullPage = true) {
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage });
  console.log('saved', `${name}.png`);
}

async function overflow(page) {
  return page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
}

const evidence = {};
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });

{
  const { context, page, consoleErrors } = await prepare(browser, { width: 1440, height: 1000 });
  await page.goto(`${BASE}/settings/integrations`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: 'الربط والتكاملات' }).waitFor({ timeout: 20_000 });
  await shot(page, 'integrations-connections-1440');
  evidence.width1440 = await overflow(page);

  await page.getByRole('tab', { name: 'واتساب' }).click();
  await page.getByRole('heading', { name: 'رسائل واتساب من النظام' }).waitFor();
  await shot(page, 'integrations-whatsapp-1440');

  await page.getByRole('tab', { name: 'الدفع' }).click();
  await page.getByRole('heading', { name: 'لينك دفع على الفاتورة' }).waitFor();
  await shot(page, 'integrations-payments-1440');

  await page.getByRole('tab', { name: 'الفاتورة الإلكترونية' }).click();
  await page.getByRole('heading', { name: 'الفاتورة الإلكترونية' }).first().waitFor();
  await shot(page, 'integrations-eta-1440');

  evidence.consoleErrors1440 = consoleErrors;
  await context.close();
}

for (const width of [390, 360, 320]) {
  const { context, page } = await prepare(browser, { width, height: 900 });
  await page.goto(`${BASE}/settings/integrations`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: 'الربط والتكاملات' }).waitFor({ timeout: 20_000 });
  await shot(page, `integrations-connections-${width}`);
  evidence[`width${width}`] = await overflow(page);
  await page.getByRole('tab', { name: 'واتساب' }).click();
  await page.getByRole('heading', { name: 'رسائل واتساب من النظام' }).waitFor();
  await shot(page, `integrations-whatsapp-${width}`);
  await context.close();
}

console.log(JSON.stringify(evidence, null, 2));
await browser.close();
