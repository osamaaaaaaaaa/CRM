/**
 * Phase-one screenshots on the production bundle, with the Supabase calls answered from
 * fixtures. Nothing reaches the live project.
 *
 * The fixture money is chosen so the screen can be checked by hand:
 *   c1 6,200,000 EGP x 2.5% = 155,000  (60/40 -> 93,000 / 62,000)
 *   c2 3,400,000 EGP x 2.5% =  85,000  (one agent)
 *   c3 2,500,000 EGP x 2.0% =  50,000  (paid)
 *   c4 4,800,000 EGP x 2.5% = 120,000  (50/50 -> 60,000 / 60,000)
 *   c5 7,500,000 EGP x 2.5% = 187,500  (due)
 * expected 275,000 | due 272,500 | paid 50,000 | 5 deals
 */
import { mkdir } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { preview } from 'vite';

const OUT = '/downloads/phase1-shots';
const SUPA = 'https://fgrckbfvpztxfjlycdwi.supabase.co';
const TENANT = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const OWNER = '11111111-1111-1111-1111-111111111111';
const PROJECT = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1';

const members = [
  {
    id: 'm1',
    tenant_id: TENANT,
    user_id: OWNER,
    email: 'owner@rawafed.test',
    full_name: 'أسامة أحمد',
    role: 'owner',
    status: 'active',
    created_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 'm2',
    tenant_id: TENANT,
    user_id: '22222222-2222-2222-2222-222222222222',
    email: 'sara@rawafed.test',
    full_name: 'سارة منصور',
    role: 'sales',
    status: 'active',
    created_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 'm3',
    tenant_id: TENANT,
    user_id: '33333333-3333-3333-3333-333333333333',
    email: 'mahmoud@rawafed.test',
    full_name: 'محمود فتحي',
    role: 'sales',
    status: 'active',
    created_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 'm4',
    tenant_id: TENANT,
    user_id: '44444444-4444-4444-4444-444444444444',
    email: 'karim@rawafed.test',
    full_name: 'كريم الشاذلي',
    role: 'sales',
    status: 'active',
    created_at: '2026-01-01T00:00:00Z',
  },
];

const shares = (id, agent, bp, amount) => ({
  id,
  agent_id: agent,
  share_bp: bp,
  amount_minor: amount,
});
const commissions = [
  {
    id: 'c1',
    deal_id: 'd1',
    deal_title: 'بيع وحدة NX-A-204',
    project_id: PROJECT,
    project_name: 'كمبوند النخيل',
    rate_bp: 250,
    base_minor: 620000000,
    expected_minor: 15500000,
    status: 'expected',
    due_date: '2026-12-28',
    paid_date: null,
    reference: null,
    shares: [
      shares('s1', '22222222-2222-2222-2222-222222222222', 6000, 9300000),
      shares('s2', '33333333-3333-3333-3333-333333333333', 4000, 6200000),
    ],
    total_count: 5,
  },
  {
    id: 'c2',
    deal_id: 'd2',
    deal_title: 'بيع وحدة NX-B-305',
    project_id: PROJECT,
    project_name: 'كمبوند النخيل',
    rate_bp: 250,
    base_minor: 340000000,
    expected_minor: 8500000,
    status: 'due',
    due_date: '2026-12-15',
    paid_date: null,
    reference: null,
    shares: [shares('s3', '22222222-2222-2222-2222-222222222222', 10000, 8500000)],
    total_count: 5,
  },
  {
    id: 'c3',
    deal_id: 'd3',
    deal_title: 'بيع وحدة NX-M-01',
    project_id: PROJECT,
    project_name: 'كمبوند النخيل',
    rate_bp: 200,
    base_minor: 250000000,
    expected_minor: 5000000,
    status: 'paid',
    due_date: '2026-11-20',
    paid_date: '2026-11-28',
    reference: 'شيك 10482',
    shares: [shares('s4', '33333333-3333-3333-3333-333333333333', 10000, 5000000)],
    total_count: 5,
  },
  {
    id: 'c4',
    deal_id: 'd4',
    deal_title: 'حجز وحدة ببرج المعادي',
    project_id: 'b1b1b1b1-b1b1-b1b1-b1b1-b1b1b1b1b1b1',
    project_name: 'برج المعادي بلازا',
    rate_bp: 250,
    base_minor: 480000000,
    expected_minor: 12000000,
    status: 'expected',
    due_date: '2027-01-10',
    paid_date: null,
    reference: null,
    shares: [
      shares('s5', '22222222-2222-2222-2222-222222222222', 5000, 6000000),
      shares('s6', '33333333-3333-3333-3333-333333333333', 5000, 6000000),
    ],
    total_count: 5,
  },
  {
    id: 'c5',
    deal_id: 'd5',
    deal_title: 'بيع إداري المعادي',
    project_id: 'b1b1b1b1-b1b1-b1b1-b1b1-b1b1b1b1b1b1',
    project_name: 'برج المعادي بلازا',
    rate_bp: 250,
    base_minor: 750000000,
    expected_minor: 18750000,
    status: 'due',
    due_date: '2026-12-22',
    paid_date: null,
    reference: null,
    shares: [shares('s7', '44444444-4444-4444-4444-444444444444', 10000, 18750000)],
    total_count: 5,
  },
];

const dormant = [
  {
    lead_id: 'l1',
    name: 'هشام عبد العال',
    phone: '+201001234567',
    status: 'contacted',
    owner_id: '22222222-2222-2222-2222-222222222222',
    last_contact_at: '2026-11-08T10:12:00Z',
    last_kind: 'call',
    last_outcome: 'no_answer',
    days_quiet: 41,
  },
  {
    lead_id: 'l2',
    name: 'منى سليم',
    phone: '+201112345678',
    status: 'qualified',
    owner_id: '33333333-3333-3333-3333-333333333333',
    last_contact_at: '2026-11-21T14:30:00Z',
    last_kind: 'whatsapp',
    last_outcome: 'callback',
    days_quiet: 28,
  },
  {
    lead_id: 'l3',
    name: 'أيمن الديب',
    phone: '+201223456789',
    status: 'contacted',
    owner_id: '22222222-2222-2222-2222-222222222222',
    last_contact_at: '2026-11-30T09:05:00Z',
    last_kind: 'call',
    last_outcome: 'answered',
    days_quiet: 19,
  },
  {
    lead_id: 'l4',
    name: 'نيرة حسن',
    phone: '+201334567890',
    status: 'new',
    owner_id: OWNER,
    last_contact_at: '2026-12-07T16:45:00Z',
    last_kind: null,
    last_outcome: null,
    days_quiet: 12,
  },
];

const project = {
  id: PROJECT,
  tenant_id: TENANT,
  name: 'كمبوند النخيل',
  developer: 'شركة النخيل للتطوير العقاري',
  developer_company_id: 'co1',
  commission_rate_bp: 250,
  broker_notes:
    'التسليم مرحلة أولى يونيو 2027. المطور بيستلم الشيكات كل خميس، وممنوع نعد بأكتر من ٣ أقساط في السنة. المخالصة بعد ٩٠ يوم من التعاقد.',
  location: 'القاهرة الجديدة - التجمع الخامس',
  description: 'كمبوند سكني على 12 فدان، ثلاث مراحل، ومركز تجاري على الشارع الرئيسي.',
  cover_path: null,
  start_date: '2026-03-01',
  created_by: OWNER,
  created_at: '2026-03-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
};

const priceRows = [
  {
    id: 'pt1',
    tenant_id: TENANT,
    project_id: PROJECT,
    name: 'استوديو',
    unit_type: 'residential',
    bedrooms: 1,
    area_from_sqm: 55,
    area_to_sqm: 65,
    price_from_minor: 220000000,
    price_per_sqm_minor: 3600000,
    notes: null,
    position: 10,
    created_by: OWNER,
    created_at: '',
    updated_at: '',
  },
  {
    id: 'pt2',
    tenant_id: TENANT,
    project_id: PROJECT,
    name: 'غرفتين',
    unit_type: 'residential',
    bedrooms: 2,
    area_from_sqm: 110,
    area_to_sqm: 130,
    price_from_minor: 340000000,
    price_per_sqm_minor: 2800000,
    notes: null,
    position: 20,
    created_by: OWNER,
    created_at: '',
    updated_at: '',
  },
  {
    id: 'pt3',
    tenant_id: TENANT,
    project_id: PROJECT,
    name: 'ثلاث غرف',
    unit_type: 'residential',
    bedrooms: 3,
    area_from_sqm: 145,
    area_to_sqm: 175,
    price_from_minor: 480000000,
    price_per_sqm_minor: 3000000,
    notes: null,
    position: 30,
    created_by: OWNER,
    created_at: '',
    updated_at: '',
  },
];
const plans = [
  {
    id: 'pp1',
    tenant_id: TENANT,
    project_id: PROJECT,
    name: '10% مقدم و7 سنوات',
    down_payment_bp: 1000,
    years: 7,
    installments_per_year: 4,
    notes: null,
    position: 10,
    created_by: OWNER,
    created_at: '',
    updated_at: '',
  },
  {
    id: 'pp2',
    tenant_id: TENANT,
    project_id: PROJECT,
    name: '20% مقدم و5 سنوات',
    down_payment_bp: 2000,
    years: 5,
    installments_per_year: 4,
    notes: null,
    position: 20,
    created_by: OWNER,
    created_at: '',
    updated_at: '',
  },
];
const materials = [
  {
    id: 'pm1',
    tenant_id: TENANT,
    project_id: PROJECT,
    title: 'بروشور المشروع 2026',
    kind: 'brochure',
    url: 'https://example.com/nakhil-brochure.pdf',
    position: 10,
    created_by: OWNER,
    created_at: '',
    updated_at: '',
  },
  {
    id: 'pm2',
    tenant_id: TENANT,
    project_id: PROJECT,
    title: 'مخطط الدور الثاني',
    kind: 'floor_plan',
    url: 'https://example.com/nakhil-floor-2.pdf',
    position: 20,
    created_by: OWNER,
    created_at: '',
    updated_at: '',
  },
];
const units = [
  {
    id: 'u1',
    tenant_id: TENANT,
    project_id: PROJECT,
    code: 'NX-A-101',
    unit_type: 'residential',
    area_sqm: 145.5,
    bedrooms: 3,
    bathrooms: 2,
    floor: 'الأول',
    building: 'عمارة A',
    price_minor: 480000000,
    currency: 'EGP',
    status: 'available',
    deal_id: null,
    notes: null,
    status_changed_at: '',
    created_by: OWNER,
    created_at: '',
    updated_at: '',
  },
  {
    id: 'u2',
    tenant_id: TENANT,
    project_id: PROJECT,
    code: 'NX-A-204',
    unit_type: 'residential',
    area_sqm: 175,
    bedrooms: 4,
    bathrooms: 3,
    floor: 'الثاني',
    building: 'عمارة A',
    price_minor: 620000000,
    currency: 'EGP',
    status: 'reserved',
    deal_id: 'd1',
    notes: null,
    status_changed_at: '',
    created_by: OWNER,
    created_at: '',
    updated_at: '',
  },
  {
    id: 'u3',
    tenant_id: TENANT,
    project_id: PROJECT,
    code: 'NX-B-305',
    unit_type: 'residential',
    area_sqm: 110,
    bedrooms: 2,
    bathrooms: 1,
    floor: 'الثالث',
    building: 'عمارة B',
    price_minor: 340000000,
    currency: 'EGP',
    status: 'sold',
    deal_id: 'd2',
    notes: null,
    status_changed_at: '',
    created_by: OWNER,
    created_at: '',
    updated_at: '',
  },
  {
    id: 'u4',
    tenant_id: TENANT,
    project_id: PROJECT,
    code: 'NX-M-01',
    unit_type: 'commercial',
    area_sqm: 60,
    bedrooms: 0,
    bathrooms: 1,
    floor: 'الأرضي',
    building: 'المول',
    price_minor: 250000000,
    currency: 'EGP',
    status: 'available',
    deal_id: null,
    notes: null,
    status_changed_at: '',
    created_by: OWNER,
    created_at: '',
    updated_at: '',
  },
];

function jwt() {
  const enc = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${enc({ alg: 'HS256', typ: 'JWT' })}.${enc({ sub: OWNER, role: 'authenticated', exp: 4102444800, app_metadata: { tenant_id: TENANT, tenant_role: 'owner' } })}.sig`;
}

const session = {
  access_token: jwt(),
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: 4102444800,
  refresh_token: 'fixture',
  user: {
    id: OWNER,
    aud: 'authenticated',
    role: 'authenticated',
    email: 'owner@rawafed.test',
    app_metadata: { tenant_id: TENANT, tenant_role: 'owner' },
    user_metadata: {},
    created_at: '2026-01-01T00:00:00Z',
  },
};

const tables = {
  tenants: [
    {
      id: TENANT,
      name: 'روافد العقارية',
      slug: 'rawafed',
      status: 'active',
      enabled_modules: [
        'leads',
        'deals',
        'projects',
        'units',
        'invoices',
        'collections',
        'reports',
      ],
      business_type: 'real_estate',
      logo_path: null,
      created_at: '',
      updated_at: '',
    },
  ],
  projects: [project],
  companies: [
    {
      id: 'co1',
      tenant_id: TENANT,
      name: 'شركة النخيل للتطوير العقاري',
      industry: 'real_estate',
      phone: null,
      email: null,
      website: null,
      city: 'القاهرة',
      address: null,
      tax_number: null,
      commercial_register: null,
      annual_revenue_minor: null,
      notes: null,
      owner_id: null,
      created_by: OWNER,
      created_at: '',
      updated_at: '',
    },
  ],
  project_unit_types: priceRows,
  project_payment_plans: plans,
  project_materials: materials,
  units,
  unit_visits: [],
  deal_commissions: [],
  deals: [],
  dormant_lead_settings: [{ tenant_id: TENANT, days: 14, updated_by: OWNER, updated_at: '' }],
};

const rpc = {
  list_team_members: members,
  my_subscription: {
    effective_status: 'active',
    plan_modules: null,
    plan_code: 'pro',
    status: 'active',
    trial_ends_at: null,
  },
  is_platform_admin: false,
  commission_rows: commissions,
  commission_totals: [
    { expected_minor: 27500000, due_minor: 27250000, paid_minor: 5000000, deals_count: 5 },
  ],
  commission_by_agent: [
    {
      agent_id: '22222222-2222-2222-2222-222222222222',
      expected_minor: 15300000,
      due_minor: 8500000,
      paid_minor: 0,
      deals_count: 2,
    },
    {
      agent_id: '33333333-3333-3333-3333-333333333333',
      expected_minor: 12200000,
      due_minor: 0,
      paid_minor: 5000000,
      deals_count: 2,
    },
    {
      agent_id: '44444444-4444-4444-4444-444444444444',
      expected_minor: 0,
      due_minor: 18750000,
      paid_minor: 0,
      deals_count: 1,
    },
  ],
  commission_by_project: [
    {
      project_id: PROJECT,
      project_name: 'كمبوند النخيل',
      expected_minor: 15500000,
      due_minor: 8500000,
      paid_minor: 5000000,
      deals_count: 3,
    },
    {
      project_id: 'b1b1b1b1-b1b1-b1b1-b1b1-b1b1b1b1b1b1',
      project_name: 'برج المعادي بلازا',
      expected_minor: 12000000,
      due_minor: 18750000,
      paid_minor: 0,
      deals_count: 2,
    },
  ],
  dormant_leads: dormant,
  project_unit_stats: [
    {
      project_id: PROJECT,
      total_count: 4,
      available_count: 2,
      reserved_count: 1,
      contracted_count: 0,
      sold_count: 1,
      min_price_minor: 250000000,
      max_price_minor: 620000000,
    },
  ],
};

await mkdir(`${OUT}/1440`, { recursive: true });
await mkdir(`${OUT}/390`, { recursive: true });

const server = await preview({ preview: { host: '127.0.0.1', port: 4191, strictPort: true } });
const origin = 'http://127.0.0.1:4191';
const browser = await chromium.launch({ channel: 'chrome', args: ['--no-sandbox'] });
const problems = [];

async function open(width) {
  const context = await browser.newContext({
    viewport: { width, height: width > 500 ? 950 : 860 },
    locale: 'ar-EG',
    timezoneId: 'Africa/Cairo',
    serviceWorkers: 'block',
  });
  await context.addInitScript(
    ([key, value]) => {
      window.localStorage.setItem(key, value);
    },
    [`sb-fgrckbfvpztxfjlycdwi-auth-token`, JSON.stringify(session)]
  );
  const page = await context.newPage();
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`console: ${message.text()}`);
  });
  await page.route(`${SUPA}/**`, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS',
      'access-control-expose-headers': 'content-range',
    };
    const json = (body, status = 200, extra = {}) =>
      route.fulfill({ json: body, status, headers: { ...headers, ...extra } });
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (url.pathname.startsWith('/auth/v1/token'))
      return json({
        access_token: session.access_token,
        token_type: 'bearer',
        expires_in: 3600,
        refresh_token: 'x',
        user: session.user,
      });
    if (url.pathname === '/auth/v1/user') return json(session.user);
    if (url.pathname.startsWith('/auth/v1/')) return json({});
    if (url.pathname.startsWith('/rest/v1/rpc/')) {
      const name = url.pathname.split('/').pop();
      return json(rpc[name] ?? null);
    }
    if (url.pathname.startsWith('/rest/v1/')) {
      const table = url.pathname.replace('/rest/v1/', '');
      const rows = tables[table];
      if (rows === undefined) return json([], 200, { 'content-range': '0-0/0' });
      const filtered = rows;
      const head = request.method() === 'HEAD' || url.searchParams.get('select') === 'id';
      const count = url.searchParams.get('limit') === '1' ? filtered.slice(0, 1) : filtered;
      return json(head ? [] : count, 200, {
        'content-range': `0-${Math.max(0, count.length - 1)}/${filtered.length}`,
      });
    }
    return json({});
  });
  return { context, page };
}

async function shot(width, name, path) {
  const { context, page } = await open(width);
  await page.goto(`${origin}${path}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  const box = await page.evaluate(() => ({
    dir: document.documentElement.dir,
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  if (box.dir !== 'rtl') problems.push(`${name}: dir=${box.dir}`);
  if (box.scrollWidth > box.clientWidth + 1)
    problems.push(`${name}: overflow ${box.scrollWidth}>${box.clientWidth}`);
  await page.screenshot({
    path: `${OUT}/${width}/${name}.png`,
    fullPage: true,
    animations: 'disabled',
  });
  await context.close();
  console.log('saved', width, name, box);
}

for (const width of [1440, 390]) {
  await shot(width, 'commissions', '/commissions');
  await shot(width, 'project-library', `/projects/${PROJECT}`);
  await shot(width, 'dormant-leads', '/leads/dormant');
}

// The action row opens a sheet: capture it once at desktop width.
{
  const { context, page } = await open(1440);
  await page.goto(`${origin}/commissions`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(900);
  await page.getByRole('button', { name: 'عمولة صفقة' }).click();
  await page.waitForTimeout(500);
  await page.screenshot({
    path: `${OUT}/1440/commission-sheet.png`,
    fullPage: false,
    animations: 'disabled',
  });
  await context.close();
  console.log('saved sheet');
}

console.log('problems:', problems.length);
for (const problem of problems.slice(0, 12)) console.log(' ', problem);
await browser.close();
await server.close();
