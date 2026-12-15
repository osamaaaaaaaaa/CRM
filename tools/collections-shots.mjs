/**
 * Live verification for the collections slice.
 *
 * Seeds a throwaway customer and a handful of invoices in the test tenant through the REST API
 * with the signed-in user's own token (RLS applies), walks the screens in a real browser at
 * 1440 and 390, captures the states, and reconciles the invoices list against the collections
 * screen. Everything it creates is deleted again at the end.
 *
 * Env: SUPA_URL, SUPA_KEY, CRM_EMAIL, CRM_PASS, SHOT_BASE.
 */
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const BASE = process.env.SHOT_BASE ?? 'http://127.0.0.1:4173';
const OUT = '/downloads/collections-shots';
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

const created = { invoices: [], activities: [], contacts: [], companies: [] };

function isoDaysAgo(days) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

async function seed() {
  const [company] = await rest('companies', {
    method: 'POST',
    body: JSON.stringify({
      name: 'شركة النور للتوريدات',
      phone: '+201055556666',
      city: 'cairo',
    }),
  });
  created.companies.push(company.id);

  const [contact] = await rest('contacts', {
    method: 'POST',
    body: JSON.stringify({
      name: 'أحمد سمير',
      phone: '+201012345678',
      whatsapp: '+201012345678',
      company_id: company.id,
      city: 'cairo',
    }),
  });
  created.contacts.push(contact.id);

  const plan = [
    {
      buyer: 'شركة النور للتوريدات',
      days: 8,
      qty: 1500,
      price: 250000,
      contact: contact.id,
      company: company.id,
      status: 'sent',
    },
    {
      buyer: 'شركة النور للتوريدات',
      days: 22,
      qty: 2000,
      price: 180000,
      contact: contact.id,
      company: company.id,
      status: 'sent',
    },
    {
      buyer: 'شركة النور للتوريدات',
      days: 45,
      qty: 1000,
      price: 640000,
      contact: contact.id,
      company: company.id,
      status: 'sent',
    },
    {
      buyer: 'شركة النور للتوريدات',
      days: 70,
      qty: 1000,
      price: 1200000,
      contact: contact.id,
      company: company.id,
      status: 'sent',
    },
    {
      buyer: 'مؤسسة الدلتا للمقاولات',
      days: 12,
      qty: 1000,
      price: 950000,
      contact: null,
      company: null,
      status: 'sent',
    },
    {
      buyer: 'مؤسسة الدلتا للمقاولات',
      days: 3,
      qty: 1000,
      price: 480000,
      contact: null,
      company: null,
      status: 'sent',
    },
    {
      buyer: 'شركة النور للتوريدات',
      days: 30,
      qty: 1000,
      price: 320000,
      contact: contact.id,
      company: company.id,
      status: 'paid',
    },
  ];

  for (const item of plan) {
    const [invoice] = await rest('invoices', {
      method: 'POST',
      body: JSON.stringify({
        buyer_name: item.buyer,
        seller_name: 'شركة اختبار',
        contact_id: item.contact,
        company_id: item.company,
        issue_date: isoDaysAgo(item.days + 15),
        due_date: isoDaysAgo(item.days),
        status: 'draft',
        notes: null,
      }),
    });
    created.invoices.push(invoice.id);

    await rest('invoice_lines', {
      method: 'POST',
      body: JSON.stringify([
        {
          invoice_id: invoice.id,
          description: 'توريد وتركيب وحدات',
          quantity_milli: item.qty,
          unit_price_minor: item.price,
          position: 10,
        },
      ]),
    });

    if (item.status === 'paid') {
      await rest(`invoices?id=eq.${invoice.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'paid', paid_at: new Date().toISOString() }),
      });
    } else {
      await rest(`invoices?id=eq.${invoice.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'sent' }),
      });
    }
  }

  return { company, contact };
}

async function cleanup() {
  for (const id of created.activities) {
    await rest(`activities?id=eq.${id}`, { method: 'DELETE' }).catch(() => {});
  }
  for (const id of created.invoices) {
    await rest(`invoice_lines?invoice_id=eq.${id}`, { method: 'DELETE' }).catch(() => {});
    await rest(`invoices?id=eq.${id}`, { method: 'DELETE' }).catch(() => {});
  }
  for (const id of created.contacts) {
    await rest(`contacts?id=eq.${id}`, { method: 'DELETE' }).catch(() => {});
  }
  for (const id of created.companies) {
    await rest(`companies?id=eq.${id}`, { method: 'DELETE' }).catch(() => {});
  }
}

function moneyToMinor(text) {
  const normalised = text
    .replace(/\u066c/g, '')
    .replace(/\u066b/g, '.')
    .replace(/,/g, '');
  const match = normalised.match(/\d+(?:\.\d+)?/);
  if (!match) return null;
  return Math.round(Number(match[0]) * 100);
}

async function cardValue(page, label) {
  // The KPI numbers animate to their value; read them once the count-up has settled.
  await page.waitForTimeout(1200);
  return page.evaluate((wanted) => {
    const cards = [...document.querySelectorAll('.crm-card')];
    for (const card of cards) {
      const paragraphs = [...card.querySelectorAll('p')];
      const first = paragraphs[0]?.textContent?.trim();
      if (first === wanted) return paragraphs[1]?.textContent?.trim() ?? null;
    }
    return null;
  }, label);
}

async function signInThroughUi(browser, viewport) {
  const context = await browser.newContext({
    viewport,
    locale: 'ar-EG',
    timezoneId: 'Africa/Cairo',
  });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => consoleErrors.push(`pageerror: ${error.message}`));

  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await page.locator('input[type=email]').fill(EMAIL);
  await page.locator('input[type=password]').fill(PASS);
  await page.getByRole('button', { name: 'دخول' }).click();
  await page.waitForURL('**/overview', { timeout: 30_000 });
  return { context, page, consoleErrors };
}

async function shot(page, name) {
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
  console.log('saved', `${name}.png`);
}

const report = {};

await signIn();
console.log('signed in as', EMAIL);
const seeded = await seed();
console.log('seeded', created.invoices.length, 'invoices');

const invoices = await rest('invoices?select=*');
const today = new Date(Date.now() + 2 * 3600_000).toISOString().slice(0, 10);
const sent = invoices.filter((row) => row.status === 'sent');
const paid = invoices.filter((row) => row.status === 'paid');
report.expected = {
  outstandingMinor: sent.reduce((sum, row) => sum + row.total_minor, 0),
  overdueMinor: sent
    .filter((row) => row.due_date && row.due_date < today)
    .reduce((sum, row) => sum + row.total_minor, 0),
  collectedMinor: paid.reduce((sum, row) => sum + row.total_minor, 0),
  sentCount: sent.length,
  paidCount: paid.length,
};

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });

// ---------- desktop ----------
{
  const { context, page, consoleErrors } = await signInThroughUi(browser, {
    width: 1440,
    height: 900,
  });

  await page.goto(`${BASE}/invoices`, { waitUntil: 'networkidle' });
  await page.getByText('عدد الفواتير').first().waitFor();
  report.invoicesScreen = {
    outstandingMinor: moneyToMinor(await cardValue(page, 'مستحق على العملاء')),
    overdueMinor: moneyToMinor(await cardValue(page, 'متأخر')),
    collectedMinor: moneyToMinor(await cardValue(page, 'محصّل')),
  };
  await shot(page, 'invoices-list-desktop');

  await page.goto(`${BASE}/collections`, { waitUntil: 'networkidle' });
  await page.getByText('أعمار المتأخرات').waitFor();
  report.collectionsScreen = {
    outstandingMinor: moneyToMinor(await cardValue(page, 'إجمالي المستحق')),
    overdueMinor: moneyToMinor(await cardValue(page, 'منه متأخر')),
    collectedMinor: moneyToMinor(await cardValue(page, 'محصّل')),
  };
  report.reconcileLine = await page.locator('p', { hasText: 'التحقق:' }).first().innerText();
  await shot(page, 'collections-desktop');

  // a bucket filter, to prove the drill-down reads the same rows
  await page.getByRole('button', { name: /متأخر 31–60 يوم/ }).click();
  await page.waitForTimeout(300);
  await shot(page, 'collections-desktop-bucket-31-60');
  await page.getByRole('button', { name: 'الكل' }).first().click();
  await page.waitForTimeout(200);

  // the reminder dialog
  await page
    .locator('button:visible', { hasText: /^تذكير$/ })
    .first()
    .click();
  await page.getByRole('dialog').waitFor();
  await shot(page, 'collections-reminder-dialog-desktop');

  let whatsappUrl = null;
  await context.route('https://wa.me/**', (route) => {
    whatsappUrl = route.request().url();
    route.abort();
  });
  const popupPromise = page.waitForEvent('popup', { timeout: 8000 }).catch(() => null);
  await page.getByRole('button', { name: 'افتح واتساب' }).click();
  const popup = await popupPromise;
  if (popup) await popup.close().catch(() => {});
  await page.waitForTimeout(1200);
  report.whatsappUrl = whatsappUrl;

  const activities = await rest('activities?select=*&kind=eq.whatsapp');
  report.loggedActivities = activities.map((row) => ({
    subject: row.subject,
    kind: row.kind,
    contact_id: row.contact_id,
    completed: Boolean(row.completed_at),
  }));
  for (const row of activities)
    if (!created.activities.includes(row.id)) created.activities.push(row.id);

  // the chase is on the customer's record
  await page.goto(`${BASE}/contacts/${seeded.contact.id}`, { waitUntil: 'networkidle' });
  await page.getByText('أحمد سمير').first().waitFor();
  await shot(page, 'contact-record-after-reminder');

  // marking paid, and the numbers staying reconciled
  await page.goto(`${BASE}/collections`, { waitUntil: 'networkidle' });
  const beforeOutstanding = moneyToMinor(await cardValue(page, 'إجمالي المستحق'));
  const invoiceTable = page
    .locator('table', { has: page.locator('th', { hasText: 'رقم الفاتورة' }) })
    .first();
  const firstRow = invoiceTable.locator('tbody tr').first();
  const firstNumber = (await firstRow.locator('td').first().innerText()).trim();
  const firstAmount = await firstRow.locator('td').nth(4).innerText();
  await firstRow.getByRole('button', { name: 'علّم كمدفوعة' }).click();
  await page.waitForTimeout(1500);
  const afterOutstanding = moneyToMinor(await cardValue(page, 'إجمالي المستحق'));
  report.markPaid = {
    beforeMinor: beforeOutstanding,
    afterMinor: afterOutstanding,
    rowAmountMinor: moneyToMinor(firstAmount),
    deltaMinor: (beforeOutstanding ?? 0) - (afterOutstanding ?? 0),
    reconcileLine: await page.locator('p', { hasText: 'التحقق:' }).first().innerText(),
  };
  await shot(page, 'collections-after-mark-paid');

  // put it back the way it was so the rest of the run reads the seeded plan
  report.markPaid.invoice = firstNumber;
  await rest(`invoices?number=eq.${encodeURIComponent(firstNumber)}`, {
    method: 'PATCH',
    body: JSON.stringify({ status: 'sent', paid_at: null }),
  });

  report.desktopConsoleErrors = consoleErrors;
  await context.close();
}

// ---------- narrow ----------
{
  const { context, page, consoleErrors } = await signInThroughUi(browser, {
    width: 390,
    height: 844,
  });

  await page.goto(`${BASE}/collections`, { waitUntil: 'networkidle' });
  await page.getByText('أعمار المتأخرات').waitFor();
  await shot(page, 'collections-mobile');

  await page
    .locator('button:visible', { hasText: /^تذكير$/ })
    .first()
    .click();
  await page.getByRole('dialog').waitFor();
  await shot(page, 'collections-reminder-dialog-mobile');

  report.mobileConsoleErrors = consoleErrors;
  await context.close();
}

// ---------- the empty screen, and the all-settled screen ----------
{
  const { context, page, consoleErrors } = await signInThroughUi(browser, {
    width: 1440,
    height: 900,
  });

  await page.route('**/rest/v1/invoices?*', (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
  });
  await page.goto(`${BASE}/collections`, { waitUntil: 'networkidle' });
  await page.getByText('مفيش فواتير لسه').first().waitFor();
  await shot(page, 'collections-empty-desktop');

  await page.unroute('**/rest/v1/invoices?*');
  const onlyPaid = invoices.filter((row) => row.status === 'paid');
  await page.route('**/rest/v1/invoices?*', (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(onlyPaid),
    });
  });
  await page.goto(`${BASE}/collections`, { waitUntil: 'networkidle' });
  await page.getByText('مفيش مستحقات دلوقتي').first().waitFor();
  await shot(page, 'collections-all-settled-desktop');

  report.emptyConsoleErrors = consoleErrors;
  await context.close();
}

// ---------- the invoice detail entry point ----------
{
  const { context, page } = await signInThroughUi(browser, { width: 1440, height: 900 });
  const late = invoices.find((row) => row.status === 'sent' && row.contact_id);
  if (late) {
    await page.goto(`${BASE}/invoices/${late.id}`, { waitUntil: 'networkidle' });
    const reminderButton = page.locator('button:visible', { hasText: /^تذكير$/ }).first();
    await reminderButton.waitFor();
    await shot(page, 'invoice-detail-reminder-button-desktop');
    await reminderButton.click();
    await page.getByRole('dialog').waitFor();
    await shot(page, 'invoice-detail-reminder-dialog-desktop');
  }
  await context.close();
}

await browser.close();
await cleanup();
console.log('cleaned up');
console.log(JSON.stringify(report, null, 2));
