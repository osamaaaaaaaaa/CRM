/**
 * Before/after screenshots of الصفقات and التحصيل on a mocked backend.
 *
 * The two screens are the argument: on a phone the first row of data has to be visible within
 * one screen of the header, and the figures and filters must not push it down. The script
 * therefore records, for each shot, where the first row of data sits on the page.
 *
 * Usage: SHOT_BASE=http://127.0.0.1:4174 SHOT_PREFIX=after node shot-deals-collections.mjs
 */
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const BASE = process.env.SHOT_BASE ?? 'http://127.0.0.1:4173';
const PREFIX = process.env.SHOT_PREFIX ?? 'shot';
const OUT = process.env.SHOT_OUT ?? '/downloads/deals-collections-shots';
const SUPABASE = 'https://mock.supabase.co';

mkdirSync(OUT, { recursive: true });

/* ------------------------------------------------------------------ fixtures */

let seed = 771119;
function rand() {
  seed ^= seed << 13;
  seed >>>= 0;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  seed >>>= 0;
  return seed / 4294967296;
}
const pick = (list) => list[Math.floor(rand() * list.length)];

const NOW = Date.now();
const DAY = 86400000;
const iso = (days) => new Date(NOW + days * DAY).toISOString();
const dateOnly = (days) => new Date(NOW + days * DAY).toISOString().slice(0, 10);

const STAGES = [
  { id: 'st-1', name: 'جديد', color: 'sky', probability: 10, sort_order: 1 },
  { id: 'st-2', name: 'تواصل', color: 'slate', probability: 25, sort_order: 2 },
  { id: 'st-3', name: 'معاينة', color: 'amber', probability: 45, sort_order: 3 },
  { id: 'st-4', name: 'تفاوض', color: 'teal', probability: 65, sort_order: 4 },
  { id: 'st-5', name: 'حجز', color: 'emerald', probability: 85, sort_order: 5 },
  { id: 'st-6', name: 'تعاقد', color: 'emerald', probability: 100, sort_order: 6 },
].map((stage) => ({ ...stage, tenant_id: 'tenant-1', created_at: iso(-90) }));

const PEOPLE = ['أحمد سمير', 'منة الله فتحي', 'كريم الجندي', 'هبة الشربيني', 'مصطفى الشناوي'];
const PROJECTS = ['كمبوند النخيل', 'زايد جيت', 'ماونتن فيو iCity', 'بالم هيلز', 'مدينتي'];
const CUSTOMERS = [
  'شركة النيل للتجارة',
  'مؤسسة الأمل',
  'مجموعة الدلتا',
  'أحمد عبد الرحمن',
  'سلمى فتحي',
  'خالد الشامي',
  'نور الدين حسن',
  'إيمان صبري',
  'طارق النجار',
];

const DEALS = Array.from({ length: 210 }, (_, index) => {
  const stage = STAGES[index % STAGES.length];
  return {
    id: `deal-${String(index).padStart(4, '0')}`,
    tenant_id: 'tenant-1',
    title: `${pick(PROJECTS)} — وحدة ${100 + index}`,
    amount_minor: Math.floor(30 + rand() * 400) * 100000,
    currency: 'EGP',
    stage_id: stage.id,
    priority: pick(['high', 'medium', 'medium', 'low']),
    expected_close_date: dateOnly(Math.floor(rand() * 60) - 10),
    company_id: null,
    owner_id: null,
    created_by: 'u-1',
    created_at: iso(-Math.floor(rand() * 90)),
    updated_at: iso(-Math.floor(rand() * 5)),
    notes: null,
  };
});

const INVOICES = Array.from({ length: 16 }, (_, index) => {
  const daysLate = [45, 32, 21, 14, 9, 4, -3, -12, -25][index % 9];
  return {
    id: `inv-${index}`,
    tenant_id: 'tenant-1',
    number: `INV-${String(1034 - index).padStart(4, '0')}`,
    serial_no: 1034 - index,
    buyer_name: CUSTOMERS[index % CUSTOMERS.length],
    total_minor: Math.floor(60 + rand() * 900) * 100000,
    currency: 'EGP',
    status: index % 5 === 0 ? 'partially_paid' : 'sent',
    issue_date: dateOnly(-60 + index * 3),
    due_date: dateOnly(daysLate * -1),
    notes: null,
    created_by: 'u-1',
    created_at: iso(-60 + index * 3),
    updated_at: iso(-10),
  };
});

const PAYMENTS = INVOICES.filter((invoice) => invoice.status === 'partially_paid').map(
  (invoice, index) => ({
    id: `pay-${index}`,
    tenant_id: 'tenant-1',
    invoice_id: invoice.id,
    amount_minor: Math.round(invoice.total_minor * 0.4),
    paid_on: dateOnly(-8),
    method: 'cash',
    reference: null,
    created_by: 'u-1',
    created_at: iso(-8),
  })
);

const CONTACTS = CUSTOMERS.map((name, index) => ({
  id: `ct-${index}`,
  tenant_id: 'tenant-1',
  name,
  phone: `010${10000000 + index * 111111}`,
  email: null,
  company_id: null,
  job_title: null,
  created_by: 'u-1',
  created_at: iso(-40),
}));

const TENANT = {
  id: 'tenant-1',
  name: 'النخبة للاستثمار العقاري',
  business_type: 'real_estate',
  logo_path: null,
  enabled_modules: [
    'leads',
    'deals',
    'quotations',
    'invoices',
    'collections',
    'projects',
    'units',
    'reservations',
    'visits',
    'brokers',
    'reports',
    'forecast',
    'automation',
    'custom_fields',
    'email',
  ],
  created_at: iso(-200),
};

const SNAPSHOT = {
  openValueMinor: 1845000000,
  weightedMinor: 742000000,
  wonValueMinor: 618000000,
  lostValueMinor: 96000000,
};

function jwt(payload) {
  const encode = (value) =>
    Buffer.from(JSON.stringify(value))
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  return `${encode({ alg: 'none', typ: 'JWT' })}.${encode(payload)}.signature`;
}

const SESSION = {
  access_token: jwt({
    sub: 'u-1',
    exp: Math.floor(NOW / 1000) + 86400,
    app_metadata: { tenant_id: 'tenant-1', tenant_role: 'owner' },
  }),
  refresh_token: 'refresh-token',
  token_type: 'bearer',
  expires_in: 86400,
  expires_at: Math.floor(NOW / 1000) + 86400,
  user: {
    id: 'u-1',
    aud: 'authenticated',
    role: 'authenticated',
    email: 'owner@rawafed.test',
    app_metadata: { tenant_id: 'tenant-1', tenant_role: 'owner' },
    user_metadata: {},
    created_at: iso(-200),
  },
};

/* --------------------------------------------------------------- the fake API */

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-expose-headers': 'content-range',
};

function json(body, extra = {}) {
  return {
    status: 200,
    headers: { 'content-type': 'application/json', ...CORS, ...extra },
    body: JSON.stringify(body),
  };
}

function page(rows, total, from, length) {
  return json(rows, { 'content-range': `${from}-${from + length - 1}/${total}` });
}

function rangeOf(header) {
  const match = /^(\d+)-(\d+)$/.exec(header ?? '');
  return match ? [Number(match[1]), Number(match[2])] : [0, 24];
}

function paged(source, url, range, searchColumns = []) {
  let rows = source.slice();
  for (const key of ['stage_id', 'priority', 'status']) {
    const raw = url.searchParams.get(key);
    if (raw) rows = rows.filter((row) => String(row[key]) === raw.replace(/^eq\./, ''));
  }
  const search = url.searchParams.get('or');
  if (search && searchColumns.length) {
    const term = decodeURIComponent(search)
      .split(',')[0]
      .replace(/^.*?ilike\./, '')
      .replace(/%/g, '')
      .toLowerCase();
    if (term) {
      rows = rows.filter((row) =>
        searchColumns.some((column) =>
          String(row[column] ?? '')
            .toLowerCase()
            .includes(term)
        )
      );
    }
  }
  const order = (url.searchParams.get('order') ?? '').split(',')[0];
  if (order) {
    const [column, direction] = order.split('.');
    const sign = direction === 'asc' ? 1 : -1;
    rows.sort((a, b) => {
      if (a[column] === b[column]) return 0;
      if (a[column] === null) return 1;
      if (b[column] === null) return -1;
      return a[column] > b[column] ? sign : -sign;
    });
  }
  const [from, to] = range;
  return page(rows.slice(from, to + 1), rows.length, from, Math.min(to - from + 1, rows.length));
}

async function handle(route) {
  const request = route.request();
  const url = new URL(request.url());
  const path = url.pathname.replace(/^\/rest\/v1/, '');
  const method = request.method();

  if (method === 'OPTIONS') {
    return route.fulfill({
      status: 204,
      headers: {
        'access-control-allow-origin': '*',
        'access-control-allow-headers': '*',
        'access-control-allow-methods': '*',
      },
      body: '',
    });
  }

  if (url.pathname.startsWith('/auth/v1/token')) return route.fulfill(json(SESSION));
  if (url.pathname === '/auth/v1/user') return route.fulfill(json(SESSION.user));
  if (url.pathname === '/auth/v1/logout') return route.fulfill({ status: 204, body: '' });

  if (path === '/rpc/ensure_default_pipeline_stages') return route.fulfill(json(STAGES));
  if (path === '/rpc/dashboard_snapshot') return route.fulfill(json(SNAPSHOT));
  if (path === '/rpc/my_subscription')
    return route.fulfill(
      json([
        {
          plan_code: 'growth',
          plan_name: 'النمو',
          effective_status: 'active',
          billing_interval: 'month',
          days_left: 21,
          plan_modules: null,
          max_users: 25,
          max_leads: 5000,
        },
      ])
    );
  if (path === '/rpc/is_platform_admin') return route.fulfill(json(false));
  if (path === '/rpc/attention_counts')
    return route.fulfill(json([{ holds: 0, leads: 0, commissions: 0, approvals: 0 }]));
  if (path === '/rpc/list_team_members')
    return route.fulfill(
      json(
        PEOPLE.map((name, index) => ({
          id: `m-${index}`,
          tenant_id: 'tenant-1',
          user_id: `u-${index + 1}`,
          email: `u${index + 1}@rawafed.test`,
          role: index === 0 ? 'owner' : 'sales',
          status: 'active',
          created_at: iso(-100),
          display_name: name,
          full_name: name,
        }))
      )
    );
  if (path.startsWith('/rpc/')) return route.fulfill(json([]));

  if (path === '/tenants') return route.fulfill(json([TENANT]));
  if (path === '/deals')
    return route.fulfill(
      paged(DEALS, url, rangeOf(request.headers()['range']), ['title', 'notes'])
    );
  if (path === '/invoices') return route.fulfill(json(INVOICES));
  if (path === '/invoice_payments') return route.fulfill(json(PAYMENTS));
  if (path === '/contacts') return route.fulfill(json(CONTACTS));
  if (path === '/companies') return route.fulfill(json([]));

  if (method === 'HEAD') {
    return route.fulfill({
      status: 200,
      headers: { 'content-type': 'application/json', ...CORS, 'content-range': '*/0' },
      body: '',
    });
  }
  return route.fulfill(json([]));
}

/* --------------------------------------------------------------------- the run */

async function shoot(browser, { route, width, height, name, scroll }) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
    locale: 'ar-EG',
  });
  await context.addInitScript((session) => {
    window.localStorage.setItem('sb-mock-auth-token', JSON.stringify(session));
  }, SESSION);

  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error).slice(0, 120)));
  await page.route(`${SUPABASE}/**`, handle);

  await page.goto(`${BASE}${route}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1800);

  const before = await page.evaluate(() => {
    // The first row of real data, found by its own text: a deal title or an invoice number.
    const marker = /— وحدة|INV-/;
    const matches = [...document.querySelectorAll('main *')]
      .filter((element) => marker.test(element.textContent ?? ''))
      .sort((a, b) => (a.textContent ?? '').length - (b.textContent ?? '').length)
      .slice(0, 6);
    if (!matches.length) return null;
    return Math.round(
      Math.min(...matches.map((element) => element.getBoundingClientRect().top + window.scrollY))
    );
  });

  const strip = await page.evaluate(() => {
    const el = document.querySelector('.snap-x');
    if (!el) return null;
    const kids = [...el.children].map((k) => {
      const r = k.getBoundingClientRect();
      return { left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width) };
    });
    const box = el.getBoundingClientRect();
    return {
      scrollLeft: el.scrollLeft,
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
      dir: getComputedStyle(el).direction,
      box: { left: Math.round(box.left), right: Math.round(box.right) },
      kids,
    };
  });
  if (strip) console.log('STRIP', route, JSON.stringify(strip));

  if (scroll) {
    await page.evaluate((value) => window.scrollTo(0, value), scroll);
    await page.waitForTimeout(400);
  }

  const measured = await page.evaluate(() => {
    const header = document.querySelector('h2');
    return {
      headerTop: header ? Math.round(header.getBoundingClientRect().top + window.scrollY) : null,
      viewport: window.innerHeight,
      pageHeight: document.body.scrollHeight,
    };
  });

  await page.screenshot({ path: `${OUT}/${PREFIX}-${name}.png` });
  await context.close();
  return { name, firstRowTop: before, ...measured, errors: errors.slice(0, 2) };
}

const browser = await chromium.launch({ channel: 'chrome' });
const results = [];

for (const width of [390, 1440]) {
  const height = width === 390 ? 844 : 900;
  results.push(
    await shoot(browser, {
      route: '/deals',
      width,
      height,
      name: `deals-${width}`,
      scroll: 0,
    })
  );
  results.push(
    await shoot(browser, {
      route: '/deals',
      width,
      height,
      name: `deals-${width}-scrolled`,
      scroll: 900,
    })
  );
  results.push(
    await shoot(browser, {
      route: '/collections',
      width,
      height,
      name: `collections-${width}`,
      scroll: 0,
    })
  );
  results.push(
    await shoot(browser, {
      route: '/collections',
      width,
      height,
      name: `collections-${width}-scrolled`,
      scroll: 900,
    })
  );
}

await browser.close();
for (const result of results) console.log(JSON.stringify(result));
console.log(`shots in ${OUT}`);
