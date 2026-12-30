/**
 * The team performance screens, on the built app, with a month of realistic work in front of
 * them.
 *
 * The bundle under test is `dist/`, built from this tree with the live project's URL, so the
 * app takes the same code path as production. Nothing reaches the network: every Supabase call
 * is answered here from a fixture of seven people, their leads, deals, tasks and targets.
 *
 * Run after `vite build`: `node tools/performance-shots.mjs`
 */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { preview } from 'vite';

const destination = process.env.SHOT_DIR ?? '/downloads/rawafed-team-performance';
const SUPABASE = 'https://fgrckbfvpztxfjlycdwi.supabase.co';
const PROJECT_REF = new URL(SUPABASE).host.split('.')[0];
const ORIGIN = 'http://127.0.0.1:4191';

const TENANT = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const OWNER = '11111111-1111-1111-1111-111111111111';

await mkdir(destination, { recursive: true });

// ---------------------------------------------------------------------------------------
// The team, as a brokerage in Giza would have it in December 2026.
// ---------------------------------------------------------------------------------------

const PEOPLE = [
  {
    userId: 'p1',
    name: 'محمد سامي',
    role: 'sales',
    leadsOwned: 84,
    leadsTouched: 23,
    followupsDue: 9,
    followupsOverdue: 2,
    dealsOpen: 6,
    dealsWon: 4,
    dealsLost: 1,
    wonMinor: 135_000_000,
    targetMinor: 120_000_000,
    lastActivityAt: '2026-12-19T09:20:00Z',
  },
  {
    userId: 'p2',
    name: 'كريم عبد الله',
    role: 'sales',
    leadsOwned: 61,
    leadsTouched: 18,
    followupsDue: 7,
    followupsOverdue: 1,
    dealsOpen: 4,
    dealsWon: 5,
    dealsLost: 2,
    wonMinor: 95_000_000,
    targetMinor: 100_000_000,
    lastActivityAt: '2026-12-18T14:10:00Z',
  },
  {
    userId: 'p3',
    name: 'منى رشاد',
    role: 'sales',
    leadsOwned: 47,
    leadsTouched: 12,
    followupsDue: 6,
    followupsOverdue: 0,
    dealsOpen: 5,
    dealsWon: 2,
    dealsLost: 1,
    wonMinor: 48_000_000,
    targetMinor: 80_000_000,
    lastActivityAt: '2026-12-17T11:05:00Z',
  },
  {
    userId: 'p4',
    name: 'أحمد فتحي',
    role: 'sales',
    leadsOwned: 39,
    leadsTouched: 6,
    followupsDue: 4,
    followupsOverdue: 3,
    dealsOpen: 3,
    dealsWon: 1,
    dealsLost: 2,
    wonMinor: 27_000_000,
    targetMinor: 90_000_000,
    lastActivityAt: '2026-12-14T16:40:00Z',
  },
  {
    userId: 'p5',
    name: 'هالة سمير',
    role: 'support',
    leadsOwned: 22,
    leadsTouched: 4,
    followupsDue: 3,
    followupsOverdue: 1,
    dealsOpen: 2,
    dealsWon: 1,
    dealsLost: 0,
    wonMinor: 12_500_000,
    targetMinor: 50_000_000,
    lastActivityAt: '2026-12-10T10:15:00Z',
  },
  {
    userId: 'p6',
    name: 'طارق منصور',
    role: 'sales',
    leadsOwned: 18,
    leadsTouched: 0,
    followupsDue: 0,
    followupsOverdue: 0,
    dealsOpen: 1,
    dealsWon: 0,
    dealsLost: 0,
    wonMinor: 0,
    targetMinor: 0,
    lastActivityAt: '2026-11-28T12:00:00Z',
  },
  {
    userId: 'p7',
    name: 'ياسمين خالد',
    role: 'viewer',
    leadsOwned: 0,
    leadsTouched: 0,
    followupsDue: 0,
    followupsOverdue: 0,
    dealsOpen: 0,
    dealsWon: 0,
    dealsLost: 0,
    wonMinor: 0,
    targetMinor: 0,
    lastActivityAt: null,
  },
];

const TEAM = PEOPLE.map((person, index) => ({
  id: `m${index + 1}`,
  user_id: person.userId,
  display_name: person.name,
  full_name: null,
  email: `${person.userId}@rawafed.example`,
  role: person.role,
  status: 'active',
  tenant_id: TENANT,
  created_at: '2026-03-01T09:00:00Z',
  updated_at: '2026-03-01T09:00:00Z',
  invited_by: null,
}));

const MONTHS = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'];
const HISTORY_SEED = [0.55, 0.7, 0.62, 0.9, 0.85, 1];

function historyFor(person, index) {
  return MONTHS.map((month, monthIndex) => {
    // December is the month on the screen, so its history point is the same figure the
    // month shows. The five before it are the shape of the year.
    if (month === '2026-12') {
      return {
        userId: person.userId,
        month,
        leadsTouched: person.leadsTouched,
        dealsWon: person.dealsWon,
        wonMinor: person.wonMinor,
        targetMinor: person.targetMinor,
      };
    }
    const target = person.targetMinor;
    const factor = HISTORY_SEED[(monthIndex + index) % HISTORY_SEED.length];
    const wonMinor = Math.round((target * factor) / 1000) * 1000;
    return {
      userId: person.userId,
      month,
      leadsTouched: Math.max(0, Math.round(person.leadsTouched * (0.5 + monthIndex / 10))),
      dealsWon: Math.round((person.dealsWon || 0) * factor),
      wonMinor: person.targetMinor > 0 ? wonMinor : 0,
      targetMinor: target,
    };
  });
}

const PERFORMANCE = {
  from: '2026-12-01',
  to: '2026-12-31',
  members: PEOPLE.map((person) => ({
    userId: person.userId,
    leadsOwned: person.leadsOwned,
    leadsTouched: person.leadsTouched,
    followupsDue: person.followupsDue,
    followupsOverdue: person.followupsOverdue,
    dealsOpen: person.dealsOpen,
    dealsWon: person.dealsWon,
    dealsLost: person.dealsLost,
    wonMinor: person.wonMinor,
    targetMinor: person.targetMinor,
    lastActivityAt: person.lastActivityAt,
  })),
  history: PEOPLE.flatMap((person, index) => historyFor(person, index)),
};

const STAGES = [
  {
    id: 's1',
    tenant_id: TENANT,
    name: 'تم التواصل',
    position: 1,
    is_won: false,
    is_lost: false,
    probability: 20,
    color: 'sky',
    created_by: OWNER,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 's2',
    tenant_id: TENANT,
    name: 'معاينة',
    position: 2,
    is_won: false,
    is_lost: false,
    probability: 45,
    color: 'teal',
    created_by: OWNER,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 's3',
    tenant_id: TENANT,
    name: 'تعاقد',
    position: 3,
    is_won: true,
    is_lost: false,
    probability: 100,
    color: 'emerald',
    created_by: OWNER,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 's4',
    tenant_id: TENANT,
    name: 'خسارة',
    position: 4,
    is_won: false,
    is_lost: true,
    probability: 0,
    color: 'rose',
    created_by: OWNER,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
];

function lead(id, name, status, updatedAt) {
  return {
    id,
    tenant_id: TENANT,
    name,
    status,
    owner_id: 'p1',
    created_by: OWNER,
    created_at: '2026-11-02T10:00:00Z',
    updated_at: updatedAt,
    phone: '01001234567',
    whatsapp: null,
    email: null,
    company_name: null,
    job_title: null,
    city: 'الجيزة',
    source: 'facebook',
    priority: 'medium',
    amount_minor: 8_000_000,
    currency: 'EGP',
    notes: null,
    next_follow_up_at: '2026-12-21T11:00:00Z',
    lost_reason: null,
    converted_contact_id: null,
  };
}

const MEMBER_LEADS = [
  lead('l1', 'شريف عبد العال', 'contacted', '2026-12-19T09:20:00Z'),
  lead('l2', 'نادية فؤاد', 'qualified', '2026-12-18T13:40:00Z'),
  lead('l3', 'حسام الدين', 'new', '2026-12-17T10:05:00Z'),
  lead('l4', 'ريهام مصطفى', 'contacted', '2026-12-15T16:20:00Z'),
  lead('l5', 'عبد الرحمن سيد', 'won', '2026-12-12T12:30:00Z'),
];

function deal(id, title, stageId, amountMinor, updatedAt) {
  return {
    id,
    tenant_id: TENANT,
    title,
    stage_id: stageId,
    owner_id: 'p1',
    created_by: OWNER,
    amount_minor: amountMinor,
    currency: 'EGP',
    created_at: '2026-12-02T10:00:00Z',
    updated_at: updatedAt,
    expected_close_date: '2026-12-28',
    lead_id: null,
    company_id: null,
    contact_id: null,
    unit_id: null,
    broker_id: null,
    broker_commission_minor: null,
    broker_commission_percent: null,
    broker_commission_type: null,
    broker_commission_paid: false,
    broker_commission_paid_at: null,
    priority: 'medium',
    notes: null,
    lost_reason: null,
  };
}

const MEMBER_DEALS = [
  deal('d1', 'شقة ١٢٠م — أبراج النيل', 's2', 42_000_000, '2026-12-18T15:00:00Z'),
  deal('d2', 'فيلا ٢٤٠م — كمبوند الريف', 's3', 68_000_000, '2026-12-16T12:00:00Z'),
  deal('d3', 'مكتب إداري ٩٠م — مول المعادي', 's1', 25_000_000, '2026-12-14T09:30:00Z'),
  deal('d4', 'شقة ١٤٠م — زايد الجديدة', 's3', 51_000_000, '2026-12-11T17:10:00Z'),
  deal('d5', 'محل تجاري — فيصل', 's4', 16_000_000, '2026-12-08T11:45:00Z'),
];

function activity(id, subject, kind, dueAt, completedAt, createdAt) {
  return {
    id,
    tenant_id: TENANT,
    subject,
    kind,
    assigned_to: 'p1',
    created_by: OWNER,
    due_at: dueAt,
    completed_at: completedAt,
    created_at: createdAt,
    updated_at: createdAt,
    description: null,
    lead_id: null,
    deal_id: null,
    contact_id: null,
    company_id: null,
    priority: 'medium',
  };
}

const MEMBER_WORK = [
  activity(
    'a1',
    'اتصال متابعة — شريف عبد العال',
    'call',
    '2026-12-21T11:00:00Z',
    null,
    '2026-12-19T09:20:00Z'
  ),
  activity(
    'a2',
    'بعث العرض السعري — نادية فؤاد',
    'whatsapp',
    '2026-12-20T10:00:00Z',
    null,
    '2026-12-18T13:40:00Z'
  ),
  activity(
    'a3',
    'معاينة فيلا الريف',
    'meeting',
    '2026-12-17T12:00:00Z',
    '2026-12-17T14:30:00Z',
    '2026-12-16T09:00:00Z'
  ),
  activity(
    'a4',
    'متابعة الدفعة الأولى',
    'call',
    '2026-12-18T10:00:00Z',
    '2026-12-16T12:00:00Z',
    '2026-12-15T08:30:00Z'
  ),
  activity('a5', 'ملاحظة على شقة المعادي', 'note', null, null, '2026-12-14T09:30:00Z'),
  activity(
    'a6',
    'اتصال أولي — حسام الدين',
    'call',
    '2026-12-14T10:00:00Z',
    '2026-12-14T10:20:00Z',
    '2026-12-13T16:00:00Z'
  ),
];

const MEMBER_LATE = [
  activity(
    'a7',
    'متابعة عرض فيلا الريف',
    'call',
    '2026-12-12T10:00:00Z',
    null,
    '2026-12-10T09:00:00Z'
  ),
  activity(
    'a8',
    'تأكيد معاينة مول المعادي',
    'call',
    '2026-12-15T13:00:00Z',
    null,
    '2026-12-13T11:00:00Z'
  ),
];

const TENANT_ROW = {
  id: TENANT,
  name: 'روافد للتسويق العقاري',
  slug: 'rawafed',
  business_type: 'real_estate',
  enabled_modules: [
    'leads',
    'deals',
    'reports',
    'forecast',
    'projects',
    'units',
    'reservations',
    'brokers',
    'visits',
    'automation',
    'custom_fields',
    'quotations',
    'invoices',
    'collections',
    'email',
  ],
  logo_path: null,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

// ---------------------------------------------------------------------------------------

const header = { alg: 'HS256', typ: 'JWT' };
const payload = {
  sub: OWNER,
  role: 'authenticated',
  exp: Math.floor(Date.now() / 1000) + 7200,
  app_metadata: { tenant_id: TENANT, tenant_role: 'owner' },
  user_metadata: {},
};
const b64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
const ACCESS_TOKEN = `${b64(header)}.${b64(payload)}.signature`;

const SESSION = {
  access_token: ACCESS_TOKEN,
  refresh_token: 'refresh',
  token_type: 'bearer',
  expires_in: 7200,
  expires_at: Math.floor(Date.now() / 1000) + 7200,
  user: {
    id: OWNER,
    aud: 'authenticated',
    role: 'authenticated',
    email: 'owner@rawafed.example',
    app_metadata: { tenant_id: TENANT, tenant_role: 'owner' },
    user_metadata: {},
    created_at: '2026-01-01T00:00:00Z',
  },
};

const server = await preview({ preview: { host: '127.0.0.1', port: 4191, strictPort: true } });
const browser = await chromium.launch({ args: ['--no-sandbox'] });

async function open(width) {
  const context = await browser.newContext({
    viewport: { width, height: width > 500 ? 1000 : 860 },
    locale: 'ar-EG',
    timezoneId: 'Africa/Cairo',
  });
  await context.addInitScript(
    ([key, session]) => window.localStorage.setItem(key, JSON.stringify(session)),
    [`sb-${PROJECT_REF}-auth-token`, SESSION]
  );
  const page = await context.newPage();
  const pageErrors = [];
  const consoleErrors = [];
  const unmatched = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });

  await page.route(`${SUPABASE}/**`, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS',
      'access-control-expose-headers': 'content-range',
    };
    const out = (body, extra = {}) =>
      route.fulfill({ json: body, status: 200, headers: { ...headers, ...extra } });
    const count = (value) => out([], { 'content-range': `0-${Math.max(0, value - 1)}/${value}` });

    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });

    if (url.pathname.startsWith('/auth/v1/token')) return out(SESSION);
    if (url.pathname === '/auth/v1/user') return out(SESSION.user);

    const rpc = url.pathname.replace('/rest/v1/rpc/', '');
    if (url.pathname.startsWith('/rest/v1/rpc/')) {
      if (rpc === 'team_performance') {
        const from = request.postDataJSON()?.p_from ?? '2026-12-01';
        const to = request.postDataJSON()?.p_to ?? '2026-12-31';
        return out({ ...PERFORMANCE, from, to });
      }
      if (rpc === 'list_team_members') return out(TEAM);
      if (rpc === 'ensure_default_pipeline_stages') return out(STAGES);
      if (rpc === 'is_platform_admin') return out(false);
      if (rpc === 'my_subscription')
        return out([
          {
            effective_status: 'active',
            status: 'active',
            plan_code: 'growth',
            plan_name: 'النمو',
            plan_modules: null,
            trial_ends_at: null,
            current_period_end: '2027-01-01T00:00:00Z',
            seats: 10,
          },
        ]);
      return out(null);
    }

    if (url.pathname === '/rest/v1/tenants') return out(TENANT_ROW);
    if (url.pathname === '/rest/v1/pipeline_stages') return out(STAGES);
    if (url.pathname === '/rest/v1/leads') {
      if (url.searchParams.get('owner_id')?.includes('p1')) return out(MEMBER_LEADS);
      return count(84);
    }
    if (url.pathname === '/rest/v1/deals') {
      if (url.searchParams.get('owner_id')?.includes('p1')) return out(MEMBER_DEALS);
      return count(14);
    }
    if (url.pathname === '/rest/v1/activities') {
      if (url.searchParams.get('assigned_to')?.includes('p1')) {
        if (url.searchParams.get('due_at')) return out(MEMBER_LATE);
        return out(MEMBER_WORK);
      }
      return count(21);
    }
    if (url.pathname === '/rest/v1/invoices') return count(6);
    if (url.pathname === '/rest/v1/quotations') return count(4);
    if (url.pathname === '/rest/v1/notifications') return out([]);
    if (url.pathname === '/rest/v1/automation_rules') return out([]);
    if (url.pathname.startsWith('/rest/v1/')) {
      unmatched.push(`${url.pathname}${url.search}`);
      return out([]);
    }
    return out({});
  });

  return { context, page, pageErrors, consoleErrors, unmatched };
}

const box = (page) =>
  page.evaluate(() => ({
    width: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
    dir: document.documentElement.dir,
  }));

async function shot(page, name) {
  await page.screenshot({
    path: `${destination}/${name}.png`,
    fullPage: true,
    animations: 'disabled',
  });
}

const seen = {};

async function teamScreen(width) {
  const { context, page, pageErrors, consoleErrors, unmatched } = await open(width);
  await page.goto(`${ORIGIN}/team/performance`, { waitUntil: 'networkidle' });
  await page.getByText('أحسن واحد في ديسمبر 2026', { exact: true }).waitFor({ timeout: 15000 });
  await page.getByText('محمد سامي', { exact: true }).first().waitFor();
  assert.equal(
    await page.getByRole('heading', { name: 'واقفين من غير حركة' }).count(),
    1,
    'the idle group is on the screen'
  );
  assert.ok((await page.getByText('طارق منصور', { exact: true }).count()) >= 1);
  assert.ok((await page.getByText('ياسمين خالد', { exact: true }).count()) >= 1);
  const geometry = await box(page);
  assert.equal(geometry.dir, 'rtl');
  assert.equal(geometry.width, width);
  assert.equal(geometry.scrollWidth, width, 'no horizontal overflow');
  await shot(page, `team-performance-${width}`);
  seen[`team${width}`] = (await page.locator('main').innerText()).replace(/\n+/g, ' | ');
  assert.deepEqual(pageErrors, []);
  assert.deepEqual(consoleErrors, []);
  assert.deepEqual(unmatched, []);
  await context.close();
}

async function memberScreen(width) {
  const { context, page, pageErrors, consoleErrors, unmatched } = await open(width);
  await page.goto(`${ORIGIN}/team/performance/p1`, { waitUntil: 'networkidle' });
  await page.getByText('ترتيبه 1 من 7', { exact: true }).waitFor({ timeout: 15000 });
  await page.getByText('شهر بشهر', { exact: true }).waitFor();
  assert.equal(
    await page.getByRole('heading', { name: 'متابعات متأخرة' }).count(),
    1,
    'the late follow-ups are on the member page'
  );
  const geometry = await box(page);
  assert.equal(geometry.dir, 'rtl');
  assert.equal(geometry.scrollWidth, width, 'no horizontal overflow');
  await shot(page, `member-performance-${width}`);
  seen[`member${width}`] = (await page.locator('main').innerText()).replace(/\n+/g, ' | ');
  assert.deepEqual(pageErrors, []);
  assert.deepEqual(consoleErrors, []);
  assert.deepEqual(unmatched, []);
  await context.close();
}

async function reportScreen(width) {
  const { context, page, pageErrors, consoleErrors, unmatched } = await open(width);
  await page.goto(`${ORIGIN}/team/performance/report`, { waitUntil: 'networkidle' });
  await page.getByText(/أحسن واحد في الفترة/).waitFor({ timeout: 15000 });
  assert.equal(await page.getByText(/واقفين من غير حركة/).count(), 1);
  const geometry = await box(page);
  assert.equal(geometry.dir, 'rtl');
  assert.equal(geometry.scrollWidth, width, 'no horizontal overflow');
  const geometryOfTable = await page.evaluate(() => {
    const header = document.querySelector('table thead th');
    const firstRow = document.querySelector('table tbody tr');
    const headerBox = header?.getBoundingClientRect();
    const rowBox = firstRow?.getBoundingClientRect();
    return {
      scrollY: window.scrollY,
      header: headerBox
        ? { top: Math.round(headerBox.top), bottom: Math.round(headerBox.bottom) }
        : null,
      firstRow: rowBox ? { top: Math.round(rowBox.top), bottom: Math.round(rowBox.bottom) } : null,
    };
  });
  console.log(`[report ${width}] table geometry`, JSON.stringify(geometryOfTable));
  await shot(page, `team-report-${width}`);
  await page.screenshot({
    path: `${destination}/team-report-${width}-viewport.png`,
    animations: 'disabled',
  });
  await page.getByRole('button', { name: 'آخر ٣ شهور' }).click();
  await page.waitForTimeout(800);
  const afterPreset = await box(page);
  assert.equal(afterPreset.scrollWidth, width, 'no horizontal overflow after the period change');
  await shot(page, `team-report-quarter-${width}`);
  seen[`report${width}`] = (await page.locator('main').innerText()).replace(/\n+/g, ' | ');
  assert.deepEqual(pageErrors, []);
  assert.deepEqual(consoleErrors, []);
  assert.deepEqual(unmatched, []);
  await context.close();
}

try {
  for (const width of [1440, 390]) {
    await teamScreen(width);
    await memberScreen(width);
    await reportScreen(width);
  }
  console.log('PASS on the built app, RTL, no horizontal overflow at 1440 and 390.');
  for (const [name, text] of Object.entries(seen)) {
    console.log(`\n[${name}]\n${text}`);
  }
  console.log(`\nScreenshots: ${destination}`);
} finally {
  await browser.close();
  await server.close();
}
