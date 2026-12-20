/**
 * Screenshots of شاشة النهاردة on a mocked backend, at 390 and 1440.
 *
 * The fixtures are shaped to exercise every reason the screen knows: a quotation nobody
 * answered, a follow-up date that passed, a promised callback, two calls nobody answered,
 * visits that ended in silence, a lead nobody has called, and one lead with nothing wrong with
 * it that must NOT appear. The script also records where the first client sits on the page, so
 * "visible without scrolling" is a measurement and not a claim.
 *
 * Usage: SHOT_BASE=http://127.0.0.1:4174 node shot-today.mjs
 */
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const BASE = process.env.SHOT_BASE ?? 'http://127.0.0.1:4174';
const OUT = process.env.SHOT_OUT ?? '/downloads/today-shots';
const SUPABASE = 'https://mock.supabase.co';
mkdirSync(OUT, { recursive: true });

const NOW = Date.now();
const DAY = 86400000;
const iso = (days, hour = 10) => {
  const date = new Date(NOW + days * DAY);
  date.setHours(hour, 0, 0, 0);
  return date.toISOString();
};
const dateOnly = (days) => new Date(NOW + days * DAY).toISOString().slice(0, 10);

const STAGES = [
  { id: 'st-1', name: 'جديد', color: 'sky', probability: 10, is_won: false, is_lost: false },
  { id: 'st-2', name: 'تواصل', color: 'slate', probability: 25, is_won: false, is_lost: false },
  { id: 'st-3', name: 'معاينة', color: 'amber', probability: 45, is_won: false, is_lost: false },
  { id: 'st-4', name: 'تفاوض', color: 'teal', probability: 65, is_won: false, is_lost: false },
  { id: 'st-5', name: 'تعاقد', color: 'emerald', probability: 100, is_won: true, is_lost: false },
  { id: 'st-6', name: 'خسارة', color: 'rose', probability: 0, is_won: false, is_lost: true },
].map((stage) => ({ ...stage, tenant_id: 'tenant-1', created_at: iso(-90), created_by: 'u-1' }));

const TEAM = ['أحمد سمير', 'منة الله فتحي', 'كريم الجندي', 'هبة الشربيني', 'مصطفى الشناوي'];

function lead(id, name, patch = {}) {
  return {
    id,
    tenant_id: 'tenant-1',
    name,
    phone: `+2010${String(11223344 + (id.length % 7) * 1111111).slice(0, 8)}`,
    whatsapp: null,
    email: null,
    source: 'facebook',
    status: 'contacted',
    priority: 'medium',
    owner_id: 'u-1',
    amount_minor: 350000000,
    currency: 'EGP',
    city: 'القاهرة الجديدة',
    company_name: null,
    notes: null,
    next_follow_up_at: null,
    created_by: 'u-1',
    created_at: iso(-20),
    updated_at: iso(-3),
    ...patch,
  };
}

const LEADS = [
  lead('lead-quote', 'محمود عبد العاطي', { next_follow_up_at: iso(-1, 9) }),
  lead('lead-followup', 'سارة منير', { next_follow_up_at: iso(-3, 9) }),
  lead('lead-callback', 'هشام الديب', { priority: 'high' }),
  lead('lead-noanswer', 'ندى شوقي'),
  lead('lead-visits', 'عمرو لطفي'),
  lead('lead-new', 'ريم قاسم', {
    status: 'new',
    created_at: iso(-2),
    updated_at: iso(-2),
    priority: 'high',
  }),
  lead('lead-today', 'وليد حجازي', { next_follow_up_at: iso(0, 8) }),
  lead('lead-quiet', 'ياسمين عادل', { created_at: iso(-40), updated_at: iso(-2) }),
  lead('lead-healthy', 'طارق سليم'),
];

function activity(id, leadId, kind, outcome, daysAgo) {
  return {
    id,
    tenant_id: 'tenant-1',
    kind,
    subject: 'متابعة',
    description: null,
    due_at: null,
    completed_at: iso(-daysAgo),
    outcome,
    priority: 'medium',
    lead_id: leadId,
    deal_id: null,
    contact_id: null,
    company_id: null,
    assigned_to: 'u-1',
    created_by: 'u-1',
    created_at: iso(-daysAgo),
    updated_at: iso(-daysAgo),
  };
}

const ACTIVITIES = [
  activity('a-1', 'lead-quote', 'call', 'answered', 7),
  activity('a-2', 'lead-followup', 'call', 'answered', 5),
  activity('a-3', 'lead-callback', 'call', 'callback', 2),
  activity('a-4', 'lead-noanswer', 'call', 'no_answer', 3),
  activity('a-5', 'lead-noanswer', 'call', 'no_answer', 5),
  activity('a-6', 'lead-visits', 'call', 'answered', 6),
  activity('a-7', 'lead-today', 'call', 'answered', 9),
  activity('a-8', 'lead-quiet', 'whatsapp', 'answered', 15),
  activity('a-9', 'lead-healthy', 'call', 'answered', 1),
];

const VISITS = [
  {
    id: 'v-1',
    tenant_id: 'tenant-1',
    lead_id: 'lead-visits',
    unit_id: null,
    title: 'معاينة',
    status: 'completed',
    scheduled_at: iso(-5),
    completed_at: iso(-5),
    duration_minutes: 45,
    outcome: 'interested',
    notes: null,
    assigned_to: 'u-1',
    created_by: 'u-1',
    created_at: iso(-6),
    updated_at: iso(-5),
  },
  {
    id: 'v-2',
    tenant_id: 'tenant-1',
    lead_id: 'lead-visits',
    unit_id: null,
    title: 'معاينة',
    status: 'completed',
    scheduled_at: iso(-9),
    completed_at: iso(-9),
    duration_minutes: 30,
    outcome: 'interested',
    notes: null,
    assigned_to: 'u-1',
    created_by: 'u-1',
    created_at: iso(-10),
    updated_at: iso(-9),
  },
];

const DEALS = [
  {
    id: 'deal-quote',
    tenant_id: 'tenant-1',
    lead_id: 'lead-quote',
    title: 'زايد جيت — وحدة 214',
    amount_minor: 480000000,
    currency: 'EGP',
    stage_id: 'st-3',
    priority: 'high',
    expected_close_date: dateOnly(20),
    unit_id: null,
    contact_id: null,
    company_id: null,
    broker_id: null,
    notes: null,
    lost_reason: null,
    owner_id: 'u-1',
    created_by: 'u-1',
    created_at: iso(-30),
    updated_at: iso(-8),
  },
  ...[
    ['deal-still-1', 'ماونتن فيو iCity — وحدة 118', 21, 720000000, 'st-4'],
    ['deal-still-2', 'كمبوند النخيل — فيلا 7', 12, 1250000000, 'st-2'],
    ['deal-still-3', 'بالم هيلز — وحدة 402', 9, 390000000, 'st-3'],
    ['deal-touched', 'مدينتي — وحدة 88', 26, 510000000, 'st-2'],
  ].map(([id, title, days, amount, stage], index) => ({
    id,
    tenant_id: 'tenant-1',
    lead_id: null,
    title,
    amount_minor: amount,
    currency: 'EGP',
    stage_id: stage,
    priority: index === 0 ? 'high' : 'medium',
    expected_close_date: dateOnly(15),
    unit_id: null,
    contact_id: `ct-${index}`,
    company_id: null,
    broker_id: null,
    notes: null,
    lost_reason: null,
    owner_id: 'u-1',
    created_by: 'u-1',
    created_at: iso(-60),
    updated_at: iso(-days),
  })),
];

const QUOTES = [
  {
    id: 'q-1',
    tenant_id: 'tenant-1',
    deal_id: 'deal-quote',
    number: 'QT-1042',
    status: 'sent',
    issue_date: dateOnly(-6),
    valid_until: dateOnly(9),
    buyer_name: 'محمود عبد العاطي',
    total_minor: 480000000,
    vat_minor: 0,
    vat_rate_bp: 0,
    subtotal_minor: 480000000,
    discount_minor: 0,
    currency: 'EGP',
    owner_id: 'u-1',
    contact_id: null,
    company_id: null,
    invoice_id: null,
    notes: null,
    accepted_at: null,
    rejected_at: null,
    seller_name: 'النخبة للاستثمار العقاري',
    seller_address: null,
    seller_tax_number: null,
    buyer_address: null,
    buyer_tax_number: null,
    serial_no: 1042,
    serial_year: 2026,
    created_by: 'u-1',
    created_at: iso(-6),
    updated_at: iso(-6),
  },
];

const CUSTOMERS = ['أحمد عبد الرحمن', 'شركة الدلتا للتوريدات', 'سلمى فتحي', 'خالد الشامي'];
const CONTACTS = CUSTOMERS.map((name, index) => ({
  id: `ct-${index}`,
  tenant_id: 'tenant-1',
  name,
  phone: `010${String(20000000 + index * 111111).slice(0, 8)}`,
  whatsapp: null,
  email: null,
  company_id: null,
  job_title: null,
  owner_id: 'u-1',
  source: null,
  notes: null,
  city: null,
  created_by: 'u-1',
  created_at: iso(-40),
  updated_at: iso(-40),
}));

const INVOICES = CUSTOMERS.map((name, index) => ({
  id: `inv-${index}`,
  tenant_id: 'tenant-1',
  number: `INV-${1050 - index}`,
  buyer_name: name,
  total_minor: [620000000, 310000000, 145000000, 88000000][index],
  currency: 'EGP',
  status: 'sent',
  issue_date: dateOnly(-60),
  due_date: dateOnly(-[45, 21, 9, 4][index]),
  contact_id: `ct-${index}`,
  company_id: null,
  deal_id: index === 3 ? 'deal-touched' : null,
  discount_minor: 0,
  subtotal_minor: 0,
  vat_minor: 0,
  vat_rate_bp: 0,
  eta_status: 'none',
  eta_uuid: null,
  eta_submitted_at: null,
  notes: null,
  owner_id: 'u-1',
  paid_at: null,
  quotation_id: null,
  seller_name: 'النخبة للاستثمار العقاري',
  seller_address: null,
  seller_tax_number: null,
  buyer_address: null,
  buyer_tax_number: null,
  void_reason: null,
  voided_at: null,
  voided_by: null,
  serial_no: 1050 - index,
  serial_year: 2026,
  created_by: 'u-1',
  created_at: iso(-60),
  updated_at: iso(-20),
}));

const DEBTS = CUSTOMERS.map((name, index) => ({
  customer_key: `ct-${index}`,
  name,
  contact_id: `ct-${index}`,
  company_id: null,
  outstanding_minor: INVOICES[index].total_minor,
  overdue_minor: INVOICES[index].total_minor,
  invoice_count: 1,
  oldest_due_date: INVOICES[index].due_date,
  max_days_late: [45, 21, 9, 4][index],
  chase_invoice_id: `inv-${index}`,
  total_count: CUSTOMERS.length,
}));

/** The last customer was called yesterday, so today's list must not ask for them again. */
const CHASE_TOUCH = {
  id: 'a-chase',
  tenant_id: 'tenant-1',
  kind: 'whatsapp',
  subject: 'تذكير سداد',
  description: null,
  due_at: null,
  completed_at: iso(0, 0),
  outcome: 'answered',
  priority: 'medium',
  lead_id: null,
  deal_id: 'deal-touched',
  contact_id: 'ct-3',
  company_id: null,
  assigned_to: 'u-1',
  created_by: 'u-1',
  created_at: iso(0, 0),
  updated_at: iso(0, 0),
};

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
  ],
  created_at: iso(-200),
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

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-expose-headers': 'content-range',
};
const json = (body, extra = {}) => ({
  status: 200,
  headers: { 'content-type': 'application/json', ...CORS, ...extra },
  body: JSON.stringify(body),
});

/** PostgREST filters the screen actually sends, applied to the fixture rows. */
function applyFilters(rows, url) {
  let out = rows.slice();
  for (const [key, raw] of url.searchParams.entries()) {
    if (['select', 'order', 'limit', 'offset', 'apikey', 'columns'].includes(key)) continue;
    if (raw.startsWith('eq.')) out = out.filter((row) => String(row[key]) === raw.slice(3));
    else if (raw.startsWith('in.(')) {
      const list = raw
        .slice(4, -1)
        .split(',')
        .map((item) => item.replace(/^"|"$/g, ''));
      out = out.filter((row) => list.includes(String(row[key])));
    } else if (raw.startsWith('not.is.')) out = out.filter((row) => row[key] !== null);
    else if (raw.startsWith('gte.'))
      out = out.filter((row) => row[key] !== null && row[key] >= raw.slice(4));
    else if (raw.startsWith('lte.'))
      out = out.filter((row) => row[key] !== null && row[key] <= raw.slice(4));
  }
  return out;
}

function applyOrder(rows, url) {
  const order = url.searchParams.get('order');
  if (!order) return rows;
  const [column, direction] = order.split(',').at(0).split('.');
  const sign = direction === 'asc' ? 1 : -1;
  return rows.slice().sort((a, b) => {
    if (a[column] === b[column]) return 0;
    if (a[column] === null || a[column] === undefined) return 1;
    if (b[column] === null || b[column] === undefined) return -1;
    return a[column] > b[column] ? sign : -sign;
  });
}

function table(rows, url) {
  let out = applyOrder(applyFilters(rows, url), url);
  const limit = Number(url.searchParams.get('limit') ?? 0);
  if (limit > 0) out = out.slice(0, limit);
  return json(out, { 'content-range': `0-${Math.max(out.length - 1, 0)}/${out.length}` });
}

const ACTIVITY_ROWS = [...ACTIVITIES, CHASE_TOUCH];

async function handle(route) {
  const request = route.request();
  const url = new URL(request.url());
  const path = url.pathname.replace(/^\/rest\/v1/, '');
  if (request.method() === 'OPTIONS') {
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
  if (path === '/rpc/collections_customers') return route.fulfill(json(DEBTS));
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
    return route.fulfill(json([{ holds: 1, leads: 3, commissions: 0, approvals: 0 }]));
  if (path === '/rpc/list_team_members')
    return route.fulfill(
      json(
        TEAM.map((name, index) => ({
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
  if (path === '/leads') return route.fulfill(table(LEADS, url));
  if (path === '/activities') return route.fulfill(table(ACTIVITY_ROWS, url));
  if (path === '/unit_visits') return route.fulfill(table(VISITS, url));
  if (path === '/deals') return route.fulfill(table(DEALS, url));
  if (path === '/quotations') return route.fulfill(table(QUOTES, url));
  if (path === '/invoices') return route.fulfill(table(INVOICES, url));
  if (path === '/contacts') return route.fulfill(table(CONTACTS, url));
  if (path === '/companies') return route.fulfill(json([]));

  if (request.method() === 'HEAD') {
    return route.fulfill({
      status: 200,
      headers: { 'content-type': 'application/json', ...CORS, 'content-range': '*/0' },
      body: '',
    });
  }
  return route.fulfill(json([]));
}

async function shoot(browser, { width, height, name, scroll = 0, open = null }) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
    locale: 'ar-EG',
    timezoneId: 'Africa/Cairo',
  });
  await context.addInitScript((session) => {
    window.localStorage.setItem('sb-mock-auth-token', JSON.stringify(session));
  }, SESSION);

  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error).slice(0, 160)));
  await page.route(`${SUPABASE}/**`, handle);
  await page.goto(`${BASE}/today`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1800);

  if (open) {
    await page.getByRole('button', { name: open }).first().click();
    await page.waitForTimeout(600);
  }
  if (scroll) {
    await page.evaluate((value) => window.scrollTo(0, value), scroll);
    await page.waitForTimeout(400);
  }

  const measured = await page.evaluate(() => {
    const heading = document.querySelector('h2');
    const firstRank = [...document.querySelectorAll('article span')].find(
      (element) => element.textContent?.trim() === '1'
    );
    const card = firstRank?.closest('article') ?? null;
    const chip = [...document.querySelectorAll('article span')].find((element) =>
      /عرض سعر|ميعاد المتابعة|مردش|زار|اتسجل|طلب معاودة/.test(element.textContent ?? '')
    );
    const chipStyle = chip ? window.getComputedStyle(chip) : null;
    return {
      chipClass: chip?.getAttribute('class') ?? null,
      chipAlign: chipStyle?.textAlign ?? null,
      chipDisplay: chipStyle?.display ?? null,
      chipWidth: chip ? Math.round(chip.getBoundingClientRect().width) : null,
      chipRect: chip ? JSON.parse(JSON.stringify(chip.getBoundingClientRect())) : null,
      heading: heading?.textContent?.trim() ?? null,
      firstCardTop: card ? Math.round(card.getBoundingClientRect().top + window.scrollY) : null,
      viewport: window.innerHeight,
      pageHeight: document.body.scrollHeight,
      overflowX: document.documentElement.scrollWidth > window.innerWidth,
      clients: document.querySelectorAll('article').length,
    };
  });

  await page.screenshot({ path: `${OUT}/today-${name}.png`, fullPage: false });
  await context.close();
  return { name, ...measured, errors: errors.slice(0, 3) };
}

const browser = await chromium.launch({ channel: 'chrome' });
const results = [];
results.push(await shoot(browser, { width: 390, height: 844, name: '390' }));
results.push(await shoot(browser, { width: 390, height: 844, name: '390-deals', scroll: 620 }));
results.push(await shoot(browser, { width: 390, height: 844, name: '390-invoices', scroll: 1180 }));
results.push(
  await shoot(browser, { width: 390, height: 844, name: '390-log-sheet', open: 'تم التواصل' })
);
results.push(
  await shoot(browser, { width: 390, height: 844, name: '390-whatsapp', open: 'واتساب' })
);
results.push(await shoot(browser, { width: 1440, height: 900, name: '1440' }));
await browser.close();
for (const result of results) console.log(JSON.stringify(result));
console.log(`shots in ${OUT}`);
