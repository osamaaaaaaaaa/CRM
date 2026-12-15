import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const BASE = process.env.SHOT_BASE ?? 'http://127.0.0.1:4173';
const OUT = '/downloads/ai-shots';
mkdirSync(OUT, { recursive: true });

const TENANT = '66fa35c1-2926-4d7f-a5d7-0c9370c5efcc';
const USER = '67ed5e84-cf01-4d89-8a97-8244ffba5da0';
const LEAD_ID = 'lead-ai-demo';

const LEAD = {
  id: LEAD_ID,
  tenant_id: TENANT,
  created_by: USER,
  owner_id: null,
  name: 'أحمد سمير',
  company_name: 'النور للتوريدات',
  job_title: 'مدير المشتريات',
  phone: '01012345678',
  whatsapp: '01012345678',
  email: 'ahmed.samir@example.com',
  city: 'cairo',
  source: 'whatsapp',
  status: 'contacted',
  priority: 'high',
  amount_minor: 2500000,
  currency: 'EGP',
  next_follow_up_at: '2026-12-15T10:00:00+02:00',
  lost_reason: null,
  notes: 'محتاج عرض سعر لعدد 40 جهاز، وسأل عن خصم الكمية.',
  converted_contact_id: null,
  created_at: '2026-12-10T09:30:00+02:00',
  updated_at: '2026-12-14T16:00:00+02:00',
};

function activity(id, kind, subject, description, due, completed) {
  return {
    id,
    tenant_id: TENANT,
    created_by: USER,
    assigned_to: null,
    lead_id: LEAD_ID,
    deal_id: null,
    contact_id: null,
    company_id: null,
    kind,
    subject,
    description,
    due_at: due,
    completed_at: completed,
    priority: 'medium',
    created_at: due,
    updated_at: due,
  };
}

const ACTIVITIES = [
  activity(
    'act-1',
    'call',
    'مكالمة تعريفية',
    'اتكلمنا عن احتياجه، عايز 40 جهاز ومهتم بالسعر.',
    '2026-12-11T11:00:00+02:00',
    '2026-12-11T11:20:00+02:00'
  ),
  activity(
    'act-2',
    'whatsapp',
    'بعتنا عرض السعر',
    'بعت العرض على واتساب وسأل عن خصم الكمية.',
    '2026-12-13T15:00:00+02:00',
    '2026-12-13T15:10:00+02:00'
  ),
  activity(
    'act-3',
    'task',
    'متابعة عرض السعر',
    'لازم رد على سؤال خصم الكمية.',
    '2026-12-15T10:00:00+02:00',
    null
  ),
];

const DEAL_ID = 'deal-ai-demo';
const STAGE_ID = 'c2e37160-58c4-46e9-ac5e-2d30dafd1915';
const DEAL = {
  id: DEAL_ID,
  tenant_id: TENANT,
  created_by: USER,
  owner_id: null,
  title: 'توريد 40 جهاز لفرع المهندسين',
  company_id: null,
  contact_id: null,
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

const TABLE_ROWS = {
  leads: [LEAD],
  activities: ACTIVITIES,
  deals: [DEAL],
  contacts: [],
  companies: [],
};

const SUMMARY = {
  summary:
    'أحمد سمير، مدير مشتريات في النور للتوريدات، جاله ليد من واتساب يوم 10 ديسمبر ومحتاج 40 جهاز. اتحرك من «جديد» لـ«تم التواصل» بعد مكالمة تعريفية، وبعتنا له عرض سعر يوم 13 ديسمبر. آخر حاجة مسجلة إنه سأل عن خصم الكمية، وميعاد المتابعة كان النهاردة الساعة 10 الصبح.',
  next_step: 'اتصل بيه النهاردة قبل 6 بالليل، ورد على خصم الكمية، وثبّت ميعاد للقرار.',
  why: 'ميعاد المتابعة اللي في السجل فات، وسؤال خصم الكمية لسه من غير رد.',
};

const FOLLOWUP = {
  message:
    'أهلاً أستاذ أحمد، أخبارك إيه؟ بتابع معاك بخصوص عرض السعر بتاع الـ40 جهاز، وحابب أرد على استفسارك عن خصم الكمية. ينفع نتكلم النهاردة الساعة 6 بالليل؟',
};

const EXTRACT = {
  name: 'منة الله فتحي',
  company: 'مطاعم بيت الكشري',
  job_title: 'مسؤولة مشتريات',
  phone: '+201098765432',
  email: '',
  source: 'whatsapp',
  city: 'giza',
  interest: 'عايزة نظام كاشير لفرعين مع متابعة المخزون',
  budget_egp: '45000',
};

const CONVERSATION = `منة: السلام عليكم، عندكم نظام كاشير؟
المندوب: وعليكم السلام، أيوه عندنا. حضرتك من شركة إيه؟
منة: مطاعم بيت الكشري، أنا مسؤولة المشتريات.
المندوب: تشرفنا يا أستاذة منة. محتاجة النظام لكام فرع؟
منة: فرعين دلوقتي، ومحتاجة متابعة المخزون كمان.
المندوب: تمام. فيه ميزانية معينة في دماغك؟
منة: حوالي 45 ألف جنيه.
المندوب: ممتاز، هجهزلك عرض سعر. رقم حضرتك إيه؟
منة: 01098765432`;

function json(route, body, status = 200) {
  return route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
}

async function mockTable(route) {
  const url = new URL(route.request().url());
  const table = url.pathname.split('/').pop();
  const rows = TABLE_ROWS[table] ?? [];
  if (route.request().method() !== 'GET') return json(route, rows[0] ?? {});
  const accept = route.request().headers()['accept'] ?? '';
  if (accept.includes('pgrst.object')) return json(route, rows[0] ?? null);
  return json(route, rows);
}

async function mockAi(route) {
  const body = JSON.parse(route.request().postData() ?? '{}');
  if (body.action === 'status') {
    return json(route, {
      ok: true,
      configured: true,
      provider: 'gemini',
      model: 'gemini-4-hydrogen',
    });
  }
  if (body.action === 'summarize') return json(route, { ok: true, data: SUMMARY });
  if (body.action === 'followup') return json(route, { ok: true, data: FOLLOWUP });
  if (body.action === 'extract') return json(route, { ok: true, data: EXTRACT });
  return json(route, { ok: false, code: 'bad_request' }, 400);
}

async function prepare(browser, viewport, withAi) {
  const context = await browser.newContext({ viewport, locale: 'ar-EG' });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });

  for (const table of Object.keys(TABLE_ROWS)) {
    await page.route(`**/rest/v1/${table}*`, mockTable);
  }
  if (withAi) await page.route('**/functions/v1/ai-assist', mockAi);

  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await page.locator('input[type=email]').fill('crmtest1797339774064@example.com');
  await page.locator('input[type=password]').fill('TestPass123!');
  await page.getByRole('button', { name: 'دخول' }).click();
  await page.waitForURL('**/overview', { timeout: 30_000 });
  return { context, page, consoleErrors };
}

async function shot(page, name, fullPage = true) {
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage });
  console.log('saved', `${name}.png`);
}

const browser = await chromium.launch();

// ---- desktop ----
{
  const { context, page, consoleErrors } = await prepare(
    browser,
    { width: 1440, height: 900 },
    true
  );

  await page.goto(`${BASE}/leads/${LEAD_ID}`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: 'أحمد سمير' }).waitFor();

  await page.getByRole('button', { name: /لخّص/ }).click();
  await page.getByText('الخطوة الجاية').waitFor({ timeout: 20_000 });
  await shot(page, 'ai-summary-desktop');

  await page.getByRole('button', { name: /اكتب متابعة/ }).click();
  await page.getByRole('button', { name: /انسخ الرسالة/ }).waitFor({ timeout: 20_000 });
  await shot(page, 'ai-followup-desktop');

  await page.goto(`${BASE}/deals/${DEAL_ID}`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /لخّص/ }).click();
  await page.getByText('الخطوة الجاية').waitFor({ timeout: 20_000 });
  await shot(page, 'ai-summary-deal-desktop');

  await page.goto(`${BASE}/leads/new`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /من محادثة/ }).click();
  await page.getByLabel('المحادثة').fill(CONVERSATION);
  await page.getByRole('button', { name: /استخرج البيانات/ }).click();
  await page.getByText('الحقول اللي اتلقطت — راجعها قبل الحفظ').waitFor({ timeout: 20_000 });
  await shot(page, 'ai-extract-desktop');

  console.log('desktop console errors:', consoleErrors.length, consoleErrors.slice(0, 5));
  await context.close();
}

// ---- narrow ----
{
  const { context, page, consoleErrors } = await prepare(
    browser,
    { width: 390, height: 844 },
    true
  );

  await page.goto(`${BASE}/leads/${LEAD_ID}`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: 'أحمد سمير' }).waitFor();

  await page.getByRole('button', { name: /لخّص/ }).click();
  await page.getByText('الخطوة الجاية').waitFor({ timeout: 20_000 });
  await shot(page, 'ai-summary-mobile');

  await page.getByRole('button', { name: /اكتب متابعة/ }).click();
  await page.getByRole('button', { name: /انسخ الرسالة/ }).waitFor({ timeout: 20_000 });
  await shot(page, 'ai-followup-mobile');

  await page.goto(`${BASE}/leads/new`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /من محادثة/ }).click();
  await page.getByLabel('المحادثة').fill(CONVERSATION);
  await page.getByRole('button', { name: /استخرج البيانات/ }).click();
  await page.getByText('الحقول اللي اتلقطت — راجعها قبل الحفظ').waitFor({ timeout: 20_000 });
  await shot(page, 'ai-extract-mobile');

  console.log('mobile console errors:', consoleErrors.length, consoleErrors.slice(0, 5));
  await context.close();
}

// ---- the honest "not set up" state, against the real (undeployed) function ----
{
  const { context, page, consoleErrors } = await prepare(
    browser,
    { width: 1440, height: 900 },
    false
  );

  await page.goto(`${BASE}/leads/${LEAD_ID}`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: 'أحمد سمير' }).waitFor();
  await page.getByRole('button', { name: /لخّص/ }).click();
  await page.getByText('الـ AI مش متظبط لسه').first().waitFor({ timeout: 20_000 });
  await shot(page, 'ai-setup-desktop');

  console.log('setup console errors:', consoleErrors.length, consoleErrors.slice(0, 5));
  await context.close();
}

await browser.close();
console.log('done');
