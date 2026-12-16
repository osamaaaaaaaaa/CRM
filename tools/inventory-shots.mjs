/**
 * Live verification for the inventory and purchase orders slice.
 *
 * Seeds items, two purchase orders (one received, one draft), a stock adjustment and an
 * issued invoice with an item line in the test tenant through the REST API with the
 * signed-in user's own token (RLS applies), then walks the real screens.
 *
 * Env: SUPA_URL, SUPA_KEY, CRM_EMAIL, CRM_PASS, SHOT_BASE, MODE.
 */
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const BASE = process.env.SHOT_BASE ?? 'http://127.0.0.1:4173';
const MODE = process.env.MODE ?? 'desktop';
const OUT = `/downloads/inventory-shots/${MODE}`;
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
const rpc = (fn, args) => rest(`rpc/${fn}`, { method: 'POST', body: JSON.stringify(args) });

const report = {};

async function seed() {
  const existing = await rest('stock_items?select=id,code');
  if (existing.length > 0) {
    report.items = existing.map((item) => item.code);
    const rows = await rest('stock_items?select=id,code');
    return Object.fromEntries(rows.map((item) => [item.code, item.id]));
  }

  const items = await rest('stock_items', {
    method: 'POST',
    body: JSON.stringify([
      {
        code: 'LED-9W',
        name: 'لمبة LED 9 وات',
        unit: 'قطعة',
        category: 'إضاءة',
        cost_price_minor: 4500,
        sale_price_minor: 7500,
        reorder_level_milli: 20000,
      },
      {
        code: 'CB-10',
        name: 'كابل نحاس 10 مم',
        unit: 'متر',
        category: 'كابلات',
        cost_price_minor: 1200,
        sale_price_minor: 1900,
        reorder_level_milli: 100000,
      },
      {
        code: 'SW-2P',
        name: 'مفتاح ثنائي',
        unit: 'قطعة',
        category: 'مفاتيح',
        cost_price_minor: 3200,
        sale_price_minor: 5500,
        reorder_level_milli: 5000,
      },
      {
        code: 'BR-32',
        name: 'قاطع كهرباء 32 أمبير',
        unit: 'قطعة',
        category: 'لوحات',
        cost_price_minor: 21000,
        sale_price_minor: 32000,
        reorder_level_milli: 1000,
      },
      {
        code: 'TK-5',
        name: 'علبة مفاتيح بلاستيك',
        unit: 'علبة',
        category: 'علب',
        cost_price_minor: 800,
        sale_price_minor: 1500,
        reorder_level_milli: 3000,
      },
    ]),
  });
  report.items = items.map((item) => item.code);
  const byCode = Object.fromEntries(items.map((item) => [item.code, item.id]));

  const [received] = await rest('purchase_orders', {
    method: 'POST',
    body: JSON.stringify({
      supplier_name: 'شركة النور للتوريدات الكهربائية',
      order_date: '2026-12-14',
      expected_date: '2026-12-16',
      notes: 'توريد دفعة الإضاءة والكابلات لفرع الجيزة',
    }),
  });
  await rest('purchase_order_lines', {
    method: 'POST',
    body: JSON.stringify([
      {
        purchase_order_id: received.id,
        stock_item_id: byCode['LED-9W'],
        quantity_milli: 120000,
        unit_cost_minor: 4500,
        position: 10,
      },
      {
        purchase_order_id: received.id,
        stock_item_id: byCode['CB-10'],
        quantity_milli: 300000,
        unit_cost_minor: 1200,
        position: 20,
      },
      {
        purchase_order_id: received.id,
        stock_item_id: byCode['BR-32'],
        quantity_milli: 40000,
        unit_cost_minor: 21000,
        position: 30,
      },
    ]),
  });
  await rest(`purchase_orders?id=eq.${received.id}`, {
    method: 'PATCH',
    body: JSON.stringify({ status: 'approved' }),
  });
  const receivedOrder = await rpc('receive_purchase_order', { p_purchase_order_id: received.id });
  report.receivedOrder = `${receivedOrder.number}:${receivedOrder.status}:${receivedOrder.subtotal_minor}`;

  const [draft] = await rest('purchase_orders', {
    method: 'POST',
    body: JSON.stringify({
      supplier_name: 'مؤسسة الرواد للتجارة',
      order_date: '2026-12-15',
      expected_date: '2026-12-20',
    }),
  });
  await rest('purchase_order_lines', {
    method: 'POST',
    body: JSON.stringify([
      {
        purchase_order_id: draft.id,
        stock_item_id: byCode['SW-2P'],
        quantity_milli: 60000,
        unit_cost_minor: 3200,
        position: 10,
      },
      {
        purchase_order_id: draft.id,
        stock_item_id: byCode['TK-5'],
        quantity_milli: 20000,
        unit_cost_minor: 800,
        position: 20,
      },
    ]),
  });
  report.draftOrder = draft.number;

  await rest('stock_movements', {
    method: 'POST',
    body: JSON.stringify({
      stock_item_id: byCode['LED-9W'],
      kind: 'adjustment',
      quantity_milli: -3000,
      reason: 'تلف أثناء التخزين',
    }),
  });

  const [invoice] = await rest('invoices', {
    method: 'POST',
    body: JSON.stringify({ buyer_name: 'مقاولات الدلتا', issue_date: '2026-12-16' }),
  });
  await rest('invoice_lines', {
    method: 'POST',
    body: JSON.stringify([
      {
        invoice_id: invoice.id,
        description: 'لمبة LED 9 وات',
        item_code: 'LED-9W',
        stock_item_id: byCode['LED-9W'],
        quantity_milli: 12000,
        unit_price_minor: 7500,
        position: 10,
      },
      {
        invoice_id: invoice.id,
        description: 'كابل نحاس 10 مم',
        item_code: 'CB-10',
        stock_item_id: byCode['CB-10'],
        quantity_milli: 40000,
        unit_price_minor: 1900,
        position: 20,
      },
    ]),
  });
  await rest(`invoices?id=eq.${invoice.id}`, {
    method: 'PATCH',
    body: JSON.stringify({ status: 'sent' }),
  });
  report.invoice = invoice.number;

  const onHand = await rest(
    'stock_items_with_stock?select=code,on_hand_milli,is_low_stock&order=code'
  );
  report.onHand = onHand.map(
    (row) => `${row.code}:${row.on_hand_milli}${row.is_low_stock ? ':low' : ''}`
  );
  return byCode;
}

async function shots(byCode) {
  const browser = await chromium.launch();
  const viewport = MODE === 'mobile' ? { width: 390, height: 900 } : { width: 1440, height: 900 };
  const context = await browser.newContext({ viewport, deviceScaleFactor: 2 });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text().slice(0, 200));
  });

  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await page.locator('input[type=email]').fill(EMAIL);
  await page.locator('input[type=password]').fill(PASS);
  await page.getByRole('button', { name: 'دخول' }).click();
  await page.waitForTimeout(3500);

  await page.goto(`${BASE}/inventory`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1800);
  await page.screenshot({ path: `${OUT}/inventory.png`, fullPage: true });

  const orders = await rest('purchase_orders?select=id,number,status&order=serial_no.asc');
  const received = orders.find((order) => order.status === 'received');
  await page.goto(`${BASE}/purchase-orders/${received.id}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/purchase-order-received.png`, fullPage: true });

  await page.goto(`${BASE}/purchase-orders`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}/purchase-orders.png`, fullPage: true });

  await page.goto(`${BASE}/inventory/${byCode['LED-9W']}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/item-movements.png`, fullPage: true });

  // The invoice editor with its new stock-item picker, so the slice is checked end to end.
  await page.goto(`${BASE}/invoices/new`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/invoice-form.png`, fullPage: true });

  report.consoleErrors = errors.slice(0, 5);
  await browser.close();
}

await signIn();
const byCode = await seed();
await shots(byCode);
console.log(JSON.stringify(report, null, 2));
