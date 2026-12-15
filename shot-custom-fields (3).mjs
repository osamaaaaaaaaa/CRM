/**
 * Live verification screenshots for custom fields and lead distribution.
 *
 * Seeds the field definitions and switches distribution on through the REST API with the
 * signed-in user's own token (RLS applies), then walks the real screens: the field builder,
 * a lead with custom values, the distribution screen, and a CSV import whose rows get
 * assigned by the rotation.
 *
 * Env: SUPA_URL, SUPA_KEY, CRM_EMAIL, CRM_PASS, SHOT_BASE, MODE (desktop|narrow).
 */
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const BASE = process.env.SHOT_BASE ?? 'http://127.0.0.1:4173';
const MODE = process.env.MODE ?? 'desktop';
const OUT = `/downloads/custom-fields-shots/${MODE}`;
const SUPA = process.env.SUPA_URL;
const KEY = process.env.SUPA_KEY;
const EMAIL = process.env.CRM_EMAIL;
const PASS = process.env.CRM_PASS;

mkdirSync(OUT, { recursive: true });

let token = '';

async function signIn() {
  const response = await fetch(`${SUPA}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: EMAIL, password: PASS }),
  });
  const body = await response.json();
  if (!body.access_token) throw new Error(`sign-in failed: ${JSON.stringify(body)}`);
  token = body.access_token;
}

async function rest(path, init = {}) {
  const response = await fetch(`${SUPA}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: KEY,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...(init.headers ?? {}),
    },
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${path} -> ${response.status} ${text}`);
  return text ? JSON.parse(text) : null;
}

const FIELDS = [
  {
    entity: 'lead',
    label: 'عدد الفروع',
    field_type: 'number',
    is_required: true,
    show_in_list: true,
    position: 10,
  },
  {
    entity: 'lead',
    label: 'نوع الحساب',
    field_type: 'select',
    options: ['عميل', 'مورد', 'شريك'],
    is_required: false,
    show_in_list: true,
    position: 20,
  },
  {
    entity: 'lead',
    label: 'تاريخ آخر زيارة',
    field_type: 'date',
    is_required: false,
    show_in_list: false,
    position: 30,
  },
  {
    entity: 'deal',
    label: 'رقم أمر الشراء',
    field_type: 'text',
    is_required: false,
    show_in_list: false,
    position: 10,
  },
  {
    entity: 'company',
    label: 'المنطقة الصناعية',
    field_type: 'text',
    is_required: false,
    show_in_list: false,
    position: 10,
  },
];

async function seedFields() {
  const existing = await rest('custom_fields?select=label');
  const labels = new Set(existing.map((row) => row.label));
  for (const field of FIELDS) {
    if (labels.has(field.label)) continue;
    await rest('custom_fields', { method: 'POST', body: JSON.stringify(field) });
  }
}

async function enableDistribution() {
  const rows = await rest('lead_distribution?select=tenant_id');
  if (rows.length === 0) {
    await rest('lead_distribution', { method: 'POST', body: JSON.stringify({ enabled: true }) });
  } else {
    await rest('lead_distribution?tenant_id=not.is.null', {
      method: 'PATCH',
      body: JSON.stringify({ enabled: true }),
    });
  }
}

async function shot(page, name, fullPage = true) {
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage });
  console.log('saved', name);
}

async function login(page) {
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await page.locator('input[type=email]').fill(EMAIL);
  await page.locator('input[type=password]').fill(PASS);
  await page.getByRole('button', { name: 'دخول' }).click();
  await page.waitForURL('**/overview', { timeout: 40_000 });
}

const browser = await chromium.launch();
const viewport = MODE === 'narrow' ? { width: 390, height: 844 } : { width: 1440, height: 900 };
const context = await browser.newContext({ viewport, locale: 'ar-EG' });
const page = await context.newPage();

await signIn();
await seedFields();
await enableDistribution();
await login(page);

await page.goto(`${BASE}/settings/fields`, { waitUntil: 'networkidle' });
await page.waitForTimeout(900);
await shot(page, 'field-builder-leads');

await page.getByRole('button', { name: 'الصفقات' }).click();
await page.waitForTimeout(500);
await shot(page, 'field-builder-deals');

await page.goto(`${BASE}/settings/distribution`, { waitUntil: 'networkidle' });
await page.waitForTimeout(900);
await shot(page, 'distribution');

await page.goto(`${BASE}/leads/new`, { waitUntil: 'networkidle' });
await page.locator('#name').fill('مؤسسة النيل للتوريدات');
await page.locator('#phone').fill('+201001234567');
await page.locator('#company_name').fill('النيل');
const branches = page.locator('input[id^="custom-field-"]').first();
await branches.fill('4');
await shot(page, 'lead-form-custom-fields');
await page.getByRole('button', { name: 'حفظ' }).first().click();
await page.waitForURL(/\/leads$/, { timeout: 40_000 });
const created = await rest(
  'leads?select=id&name=eq.مؤسسة النيل للتوريدات&order=created_at.desc&limit=1'
);
const leadId = created[0].id;
await page.goto(`${BASE}/leads/${leadId}`, { waitUntil: 'networkidle' });

// The single-choice value is set through the same server call the form uses, so the record
// on screen carries both a number and a choice.
const fields = await rest('custom_fields?select=id,label&entity=eq.lead');
const branchesField = fields.find((f) => f.label === 'عدد الفروع');
const accountField = fields.find((f) => f.label === 'نوع الحساب');
await rest('rpc/set_custom_field_values', {
  method: 'POST',
  body: JSON.stringify({
    p_entity: 'lead',
    p_record_id: leadId,
    p_values: { [branchesField.id]: '4', [accountField.id]: 'عميل' },
  }),
});
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(900);
await shot(page, 'lead-detail-custom-fields');

// Each pass uses its own phone numbers, so the second pass is not all duplicates of the first.
const tag = MODE === 'narrow' ? '7' : '4';
const csv = [
  'الاسم,الموبايل,الشركة,عدد الفروع,نوع الحساب',
  `شركة الدلتا للتجارة,+20111222333${tag},الدلتا,6,مورد`,
  `مطاعم البحر,+20122333444${tag},البحر,2,عميل`,
].join('\n');
const csvPath = '/tmp/import-custom-fields.csv';
writeFileSync(csvPath, csv, 'utf8');

await page.goto(`${BASE}/leads/import`, { waitUntil: 'networkidle' });
await page.locator('input[type=file]').setInputFiles(csvPath);
await page.waitForTimeout(1500);
await shot(page, 'import-mapping');
await page.getByRole('button', { name: /معاينة/ }).click();
await page.waitForTimeout(800);
await page.getByRole('button', { name: /ابدأ الاستيراد/ }).click();
await page.waitForTimeout(3000);
await shot(page, 'import-done');

await page.goto(`${BASE}/leads`, { waitUntil: 'networkidle' });
await page.waitForTimeout(1500);
await shot(page, 'leads-list-owner-and-custom-columns');

await browser.close();
console.log('done', MODE);
