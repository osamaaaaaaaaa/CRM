import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

/**
 * Screenshots for the WhatsApp slice. The Supabase REST layer is mocked so the
 * shots show fixed, realistic records, but the sign-in is a real session and the
 * components, the link builder and the activity payload are the shipped code.
 * The wa.me URL the button opens and the activity row it posts are printed.
 */

const BASE = process.env.SHOT_BASE ?? 'http://127.0.0.1:4173';
const OUT = '/downloads/wa-shots';
mkdirSync(OUT, { recursive: true });

const TENANT = '66fa35c1-2926-4d7f-a5d7-0c9370c5efcc';
const USER = '67ed5e84-cf01-4d89-8a97-8244ffba5da0';
const STAGE_ID = 'c2e37160-58c4-46e9-ac5e-2d30dafd1915';

const TENANT_ROW = {
  id: TENANT,
  name: 'شركة اختبار',
  slug: 'test',
  status: 'active',
  phone: null,
  city: 'cairo',
  address: null,
  tax_number: null,
  commercial_register: null,
  industry: null,
  logo_path: null,
  created_at: '2026-12-01T09:00:00+02:00',
  updated_at: '2026-12-01T09:00:00+02:00',
};

const LEAD_ID = 'lead-wa-demo';
const LEAD = {
  id: LEAD_ID,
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
  next_follow_up_at: '2026-12-18T11:00:00+02:00',
  lost_reason: null,
  notes: 'محتاج عرض سعر لعدد 40 جهاز، وسأل عن خصم الكمية.',
  converted_contact_id: null,
  created_at: '2026-12-10T09:30:00+02:00',
  updated_at: '2026-12-14T16:00:00+02:00',
};

const LEAD_NO_PHONE = {
  ...LEAD,
  id: 'lead-wa-nophone',
  name: 'منة الله فتحي',
  phone: null,
  whatsapp: null,
  status: 'new',
};

const CONTACT_ID = 'contact-wa-demo';
const CONTACT = {
  id: CONTACT_ID,
  tenant_id: TENANT,
  created_by: USER,
  owner_id: null,
  company_id: 'company-wa-demo',
  name: 'أحمد سمير',
  job_title: 'مدير المشتريات',
  phone: '01012345678',
  whatsapp: null,
  email: 'ahmed.samir@example.com',
  city: 'cairo',
  source: 'whatsapp',
  notes: null,
  created_at: '2026-12-10T09:30:00+02:00',
  updated_at: '2026-12-14T16:00:00+02:00',
};

const COMPANY = {
  id: 'company-wa-demo',
  tenant_id: TENANT,
  created_by: USER,
  owner_id: null,
  name: 'النور للتوريدات',
  phone: '0223456789',
  website: null,
  industry: 'trading',
  city: 'cairo',
  address: null,
  tax_number: null,
  commercial_register: null,
  employees_count: 40,
  annual_revenue_minor: null,
  currency: 'EGP',
  logo_path: null,
  notes: null,
  created_at: '2026-12-10T09:30:00+02:00',
  updated_at: '2026-12-14T16:00:00+02:00',
};

const DEAL_ID = 'deal-wa-demo';
const DEAL = {
  id: DEAL_ID,
  tenant_id: TENANT,
  created_by: USER,
  owner_id: null,
  title: 'توريد 40 جهاز لفرع المهندسين',
  company_id: COMPANY.id,
  contact_id: CONTACT_ID,
  lead_id: LEAD_ID,
  stage_id: STAGE_ID,
  priority: 'high',
  amount_minor: 2500000,
  currency: 'EGP',
  expected_close_date: '2026-12-24',
  lost_reason: null,
  notes: 'العرض اتبعت بـ 2,500,000 ج.م، والعميل طالب خصم على الكمية.',
  created_at: '2026-12-12T10:00:00+02:00',
  updated_at: '2026-12-14T16:00:00+02:00',
};

const INVOICE_ID = 'invoice-wa-demo';
const INVOICE = {
  id: INVOICE_ID,
  tenant_id: TENANT,
  created_by: USER,
  owner_id: null,
  number: 'INV-2026-0007',
  serial_year: 2026,
  serial_no: 7,
  buyer_name: 'أحمد سمير',
  buyer_tax_number: null,
  buyer_address: null,
  seller_name: 'شركة اختبار',
  seller_tax_number: null,
  seller_address: null,
  company_id: COMPANY.id,
  contact_id: CONTACT_ID,
  deal_id: DEAL_ID,
  issue_date: '2026-12-12',
  due_date: '2026-12-26',
  status: 'sent',
  currency: 'EGP',
  subtotal_minor: 2500000,
  discount_minor: 0,
  vat_minor: 350000,
  vat_rate_bp: 1400,
  total_minor: 2850000,
  paid_at: null,
  notes: null,
  eta_status: 'not_ready',
  eta_uuid: null,
  eta_submitted_at: null,
  created_at: '2026-12-12T12:00:00+02:00',
  updated_at: '2026-12-12T12:00:00+02:00',
};

const STAGES = [
  {
    id: STAGE_ID,
    tenant_id: TENANT,
    created_by: USER,
    name: 'عرض السعر',
    position: 2,
    probability: 40,
    color: 'blue',
    is_won: false,
    is_lost: false,
    created_at: '2026-12-12T10:00:00+02:00',
    updated_at: '2026-12-12T10:00:00+02:00',
  },
];

const TABLE_ROWS = {
  tenants: [TENANT_ROW],
  leads: [LEAD, LEAD_NO_PHONE],
  deals: [DEAL],
  contacts: [CONTACT],
  companies: [COMPANY],
  invoices: [INVOICE],
  invoice_lines: [],
  activities: [],
  pipeline_stages: STAGES,
};

const POSTS = [];

function json(route, body, status = 200) {
  return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
}

async function mockRest(route) {
  const request = route.request();
  const url = new URL(request.url());
  const parts = url.pathname.split('/');
  const rpcIndex = parts.indexOf('rpc');

  if (rpcIndex >= 0) {
    const name = parts[rpcIndex + 1];
    if (name === 'ensure_default_pipeline_stages') return json(route, STAGES);
    return json(route, []);
  }

  const table = parts[parts.length - 1];

  if (request.method() !== 'GET') {
    POSTS.push({ table, body: request.postData() });
    const rows = TABLE_ROWS[table] ?? [];
    return json(route, { ...(rows[0] ?? {}), id: `created-${table}` }, 201);
  }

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

async function mockAi(route) {
  const body = JSON.parse(route.request().postData() ?? '{}');
  if (body.action === 'status') {
    return json(route, { ok: true, configured: true, provider: 'gemini', model: 'gemini' });
  }
  if (body.action === 'followup') {
    return json(route, {
      ok: true,
      data: {
        message:
          'أهلاً أستاذ أحمد، بتابع معاك بخصوص عرض السعر بتاع الـ40 جهاز. لو تحب أعدّل بند أو أظبط الكمية قولّي، ونقفل الموضوع بكرة الصبح.',
      },
    });
  }
  return json(route, { ok: false, code: 'bad_request' }, 400);
}

async function prepare(browser, viewport) {
  const context = await browser.newContext({ viewport, locale: 'ar-EG' });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });

  await page.addInitScript(() => {
    window.__waOpened = [];
    window.open = (...args) => {
      window.__waOpened.push(args[0]);
      return null;
    };
  });

  await page.route('**/rest/v1/**', mockRest);
  await page.route('**/functions/v1/ai-assist', mockAi);

  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await page.locator('input[type=email]').fill('crmtest1797339774064@example.com');
  await page.locator('input[type=password]').fill('TestPass123!');
  await page.getByRole('button', { name: 'دخول' }).click();
  await page.waitForURL('**/overview', { timeout: 30_000 });

  return { context, page, consoleErrors };
}

async function shot(page, name, fullPage = true) {
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage });
  console.log('saved', `${name}.png`);
}

async function openPanel(page, path, heading) {
  await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: heading }).waitFor({ timeout: 20_000 });
  await page.getByRole('button', { name: 'واتساب', exact: true }).click();
  await page.getByRole('heading', { name: 'ابعت واتساب' }).waitFor({ timeout: 10_000 });
}

const evidence = {};
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });

// ---- desktop: the lead, the deal, the invoice ----
{
  const { context, page, consoleErrors } = await prepare(browser, { width: 1440, height: 1000 });

  await openPanel(page, `/leads/${LEAD_ID}`, 'أحمد سمير');
  await shot(page, 'whatsapp-lead-desktop');

  // pick another template, then let the AI draft over it
  await page.getByRole('button', { name: 'تذكير متابعة', exact: true }).click();
  await shot(page, 'whatsapp-template-switch-desktop');

  await page.getByRole('button', { name: /اكتبها بالـAI/ }).click();
  await page.getByText('بتابع معاك بخصوص عرض السعر بتاع الـ40 جهاز').waitFor({ timeout: 20_000 });
  await shot(page, 'whatsapp-ai-draft-desktop');

  // send it: capture the link and the activity payload
  await page.getByRole('button', { name: 'افتح واتساب' }).click();
  await page.getByText('اتسجلت الرسالة في سجل النشاط').waitFor({ timeout: 15_000 });
  evidence.openedLinks = await page.evaluate(() => window.__waOpened);
  await shot(page, 'whatsapp-sent-desktop', false);

  await openPanel(page, `/deals/${DEAL_ID}`, 'توريد 40 جهاز لفرع المهندسين');
  await shot(page, 'whatsapp-deal-desktop');

  await openPanel(page, `/invoices/${INVOICE_ID}`, 'INV-2026-0007');
  await shot(page, 'whatsapp-invoice-desktop');

  await openPanel(page, `/leads/${LEAD_NO_PHONE.id}`, 'منة الله فتحي');
  await page.getByRole('button', { name: 'افتح واتساب' }).click();
  await page.getByText('مفيش رقم موبايل على السجل ده').first().waitFor({ timeout: 10_000 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, 'whatsapp-no-phone-desktop', false);

  evidence.desktopConsoleErrors = consoleErrors;
  await context.close();
}

// ---- narrow ----
{
  const { context, page, consoleErrors } = await prepare(browser, { width: 390, height: 844 });

  await openPanel(page, `/leads/${LEAD_ID}`, 'أحمد سمير');
  await shot(page, 'whatsapp-lead-narrow');

  await openPanel(page, `/invoices/${INVOICE_ID}`, 'INV-2026-0007');
  await shot(page, 'whatsapp-invoice-narrow');

  evidence.narrowConsoleErrors = consoleErrors;
  await context.close();
}

await browser.close();

evidence.activitiesPosted = POSTS.filter((post) => post.table === 'activities');
writeFileSync(`${OUT}/evidence.json`, JSON.stringify(evidence, null, 2));
console.log(JSON.stringify(evidence, null, 2));
console.log('done');
