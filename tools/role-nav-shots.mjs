/**
 * Screenshots of the navigation, one per role, at 1440 and 390, in Arabic and English.
 *
 * The backend is mocked at the network layer (the same trick as shot-today.mjs), so what is
 * being photographed is this build's navigation and nothing else. For each role the script also
 * records what the rail actually contained, in order, and what the phone tab bar offered — the
 * screenshot shows it, the log proves it.
 *
 * Usage: SHOT_BASE=http://127.0.0.1:4174 node tools/role-nav-shots.mjs
 */
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const BASE = process.env.SHOT_BASE ?? 'http://127.0.0.1:4174';
const OUT = process.env.SHOT_OUT ?? '/downloads/role-nav-shots';
const SUPABASE = 'https://mock.supabase.co';
mkdirSync(OUT, { recursive: true });

const NOW = Date.now();
const DAY = 86_400_000;
const iso = (days, hour = 10) => {
  const date = new Date(NOW + days * DAY);
  date.setHours(hour, 0, 0, 0);
  return date.toISOString();
};
const dateOnly = (days) => new Date(NOW + days * DAY).toISOString().slice(0, 10);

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
    'email',
    'automation',
    'custom_fields',
  ],
  created_at: iso(-200),
};

const STAGES = [
  { id: 'st-1', name: 'جديد', color: 'sky', probability: 10, is_won: false, is_lost: false },
  { id: 'st-2', name: 'تفاوض', color: 'teal', probability: 65, is_won: false, is_lost: false },
  { id: 'st-5', name: 'تعاقد', color: 'emerald', probability: 100, is_won: true, is_lost: false },
].map((stage) => ({ ...stage, tenant_id: 'tenant-1', created_at: iso(-90), created_by: 'u-1' }));

const TEAM = [
  {
    id: 'm-1',
    user_id: 'u-1',
    email: 'owner@rawafed.test',
    role: 'owner',
    display_name: 'أسامة أحمد',
  },
  {
    id: 'm-2',
    user_id: 'u-2',
    email: 'manager@rawafed.test',
    role: 'admin',
    display_name: 'منة الله فتحي',
  },
  {
    id: 'm-3',
    user_id: 'u-3',
    email: 'sales@rawafed.test',
    role: 'sales',
    display_name: 'كريم الجندي',
  },
  {
    id: 'm-4',
    user_id: 'u-4',
    email: 'marketing@rawafed.test',
    role: 'marketing',
    display_name: 'هبة الشربيني',
  },
].map((member) => ({ ...member, tenant_id: 'tenant-1', status: 'active', created_at: iso(-100) }));

/** Leads shaped for the marketing screen: entries today, entries nobody owns, entries left alone. */
function lead(id, name, source, status, createdDaysAgo, ownerId) {
  return {
    id,
    tenant_id: 'tenant-1',
    name,
    phone: '+2010000000' + id.slice(-2),
    whatsapp: null,
    email: null,
    company_name: null,
    job_title: null,
    source,
    status,
    priority: 'medium',
    owner_id: ownerId,
    converted_contact_id: null,
    amount_minor: 0,
    currency: 'EGP',
    city: null,
    notes: null,
    next_follow_up_at: null,
    created_by: 'u-4',
    created_at: iso(createdDaysAgo, createdDaysAgo === 0 ? 9 : 12),
    updated_at: iso(createdDaysAgo, createdDaysAgo === 0 ? 9 : 12),
  };
}

const LEADS = [
  lead('lead-01', 'محمود عبد العاطي', 'facebook', 'new', 0, null),
  lead('lead-02', 'سلمى فتحي', 'facebook', 'new', 0, null),
  lead('lead-03', 'خالد الشامي', 'facebook', 'contacted', 0, 'u-3'),
  lead('lead-04', 'نورهان سمير', 'facebook', 'qualified', 0, 'u-3'),
  lead('lead-05', 'أحمد عبد الرحمن', 'whatsapp', 'new', 0, null),
  lead('lead-06', 'شركة الدلتا للتوريدات', 'whatsapp', 'contacted', 0, 'u-3'),
  lead('lead-07', 'ياسمين مراد', 'website', 'new', 0, null),
  lead('lead-08', 'عمرو حسن', 'referral', 'new', 0, null),
  lead('lead-09', 'هالة كمال', 'facebook', 'won', -30, 'u-3'),
  lead('lead-10', 'طارق منير', 'facebook', 'lost', -40, 'u-3'),
  lead('lead-11', 'إيمان سعيد', 'website', 'won', -25, 'u-3'),
  lead('lead-12', 'مصطفى الشناوي', 'exhibition', 'new', -6, null),
  lead('lead-13', 'دينا عادل', 'exhibition', 'new', -4, null),
  lead('lead-14', 'باسم رشدي', 'cold_call', 'new', -9, null),
  lead('lead-15', 'شريف صابر', 'referral', 'contacted', -20, 'u-3'),
];

function jwt(payload) {
  const encode = (value) =>
    Buffer.from(JSON.stringify(value))
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  return `${encode({ alg: 'none', typ: 'JWT' })}.${encode(payload)}.signature`;
}

function sessionFor(role, userId, email) {
  const claims = {
    sub: userId,
    exp: Math.floor(NOW / 1000) + 86400,
    app_metadata: { tenant_id: 'tenant-1', tenant_role: role },
  };
  return {
    access_token: jwt(claims),
    refresh_token: 'refresh-token',
    token_type: 'bearer',
    expires_in: 86400,
    expires_at: Math.floor(NOW / 1000) + 86400,
    user: {
      id: userId,
      aud: 'authenticated',
      role: 'authenticated',
      email,
      app_metadata: { tenant_id: 'tenant-1', tenant_role: role },
      user_metadata: {},
      created_at: iso(-200),
    },
  };
}

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-expose-headers': 'content-range',
};
const json = (body, extra = {}) => ({
  status: 200,
  headers: { 'content-type': 'application/json', ...CORS, ...extra },
  body: JSON.stringify(body),
});

function applyFilters(rows, url) {
  let out = rows.slice();
  for (const [key, raw] of url.searchParams.entries()) {
    if (['select', 'order', 'limit', 'offset', 'apikey', 'columns'].includes(key)) continue;
    if (raw === 'is.null') out = out.filter((row) => row[key] === null || row[key] === undefined);
    else if (raw.startsWith('eq.')) out = out.filter((row) => String(row[key]) === raw.slice(3));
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

  if (url.pathname.startsWith('/auth/v1/token')) return route.fulfill(json(SESSION_CURRENT));
  if (url.pathname === '/auth/v1/user') return route.fulfill(json(SESSION_CURRENT.user));
  if (url.pathname === '/auth/v1/logout') return route.fulfill({ status: 204, body: '' });

  if (path === '/rpc/ensure_default_pipeline_stages') return route.fulfill(json(STAGES));
  if (path === '/rpc/is_platform_admin') return route.fulfill(json(false));
  if (path === '/rpc/attention_counts')
    return route.fulfill(
      json([{ holds: 0, leads: 2, commissions: 0, approvals: 1, cold_leads: 0 }])
    );
  if (path === '/rpc/attention_items') return route.fulfill(json([]));
  if (path === '/rpc/list_team_members') return route.fulfill(json(TEAM));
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
  if (path.startsWith('/rpc/')) return route.fulfill(json([]));

  if (path === '/tenants') return route.fulfill(json([TENANT]));
  if (path === '/leads') return route.fulfill(table(LEADS, url));
  if (path === '/deals') return route.fulfill(table([], url));
  if (path === '/invoices') return route.fulfill(table([], url));
  if (path === '/quotations') return route.fulfill(table([], url));
  if (path === '/activities') return route.fulfill(table([], url));
  if (path === '/contacts') return route.fulfill(table([], url));
  if (path === '/companies') return route.fulfill(table([], url));

  if (request.method() === 'HEAD') {
    return route.fulfill({
      status: 200,
      headers: { 'content-type': 'application/json', ...CORS, 'content-range': '*/0' },
      body: '',
    });
  }
  return route.fulfill(json([]));
}

/** The session the mock answers token refreshes with; replaced per role before each shot. */
let SESSION_CURRENT = sessionFor('owner', 'u-1', 'owner@rawafed.test');

async function shoot(browser, { role, width, lang, userId, email, name }) {
  SESSION_CURRENT = sessionFor(role, userId, email);
  const height = width === 390 ? 844 : 900;
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
    locale: lang === 'ar' ? 'ar-EG' : 'en-US',
    timezoneId: 'Africa/Cairo',
  });
  await context.addInitScript(
    ({ session, language }) => {
      window.localStorage.setItem('sb-mock-auth-token', JSON.stringify(session));
      window.localStorage.setItem('rawafed.lang', language);
    },
    { session: SESSION_CURRENT, language: lang }
  );

  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error).slice(0, 200)));
  await page.route(`${SUPABASE}/**`, handle);

  // The front door has to land on النهاردة for every role, so the shot starts there.
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1800);
  const landedOn = new URL(page.url()).pathname;

  if (width === 390) {
    // The drawer opener is the button that owns `aria-expanded`, whatever the language.
    const opener = page.locator('button[aria-expanded]').last();
    if ((await opener.count()) > 0) {
      await opener.click();
      await page.waitForTimeout(700);
    } else {
      errors.push('no drawer opener');
      await page.screenshot({ path: `${OUT}/${name}-debug.png`, fullPage: false });
    }
  }

  const rail = await page.evaluate(() => {
    const nav = document.querySelector('nav');
    if (!nav) return [];
    return [...nav.querySelectorAll('a')].map((link) => (link.textContent ?? '').trim());
  });

  const tabs = await page.evaluate(() => {
    const bar = document.querySelector('nav[aria-label]');
    if (!bar) return [];
    return [...bar.querySelectorAll('a, button')].map((item) => (item.textContent ?? '').trim());
  });

  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: false });
  await context.close();
  return { name, landedOn, rail: rail.filter(Boolean), tabs: tabs.filter(Boolean), errors };
}

const ROLES = [
  { role: 'owner', userId: 'u-1', email: 'owner@rawafed.test', label: 'owner' },
  { role: 'admin', userId: 'u-2', email: 'manager@rawafed.test', label: 'manager' },
  { role: 'sales', userId: 'u-3', email: 'sales@rawafed.test', label: 'sales' },
  { role: 'marketing', userId: 'u-4', email: 'marketing@rawafed.test', label: 'marketing' },
];

const browser = await chromium.launch({ channel: 'chrome' });
const results = [];
for (const entry of ROLES) {
  for (const lang of ['ar', 'en']) {
    for (const width of [1440, 390]) {
      results.push(
        await shoot(browser, {
          ...entry,
          lang,
          width,
          name: `nav-${entry.label}-${width}-${lang}`,
        })
      );
    }
  }
}
await browser.close();

for (const result of results) {
  console.log(
    JSON.stringify({
      name: result.name,
      landedOn: result.landedOn,
      rail: result.rail.length,
      railItems: result.rail,
      tabs: result.tabs,
      errors: result.errors.slice(0, 2),
    })
  );
}
console.log(`shots in ${OUT}`);
