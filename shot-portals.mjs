import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const BASE = process.env.SHOT_BASE ?? 'http://127.0.0.1:4173';
const OUT = '/downloads/shots';
mkdirSync(OUT, { recursive: true });

const TENANT = '66fa35c1-2926-4d7f-a5d7-0c9370c5efcc';
const USER = '67ed5e84-cf01-4d89-8a97-8244ffba5da0';
const PROJECT = 'project-1';
const UNIT = 'unit-1';

const TENANT_ROW = {
  id: TENANT,
  name: 'روافد العقارية',
  slug: 'rawafed',
  business_type: 'real_estate',
  enabled_modules: [
    'reports', 'forecast', 'leads', 'deals', 'quotations', 'invoices', 'collections',
    'automation', 'custom_fields', 'email', 'projects', 'units', 'reservations', 'brokers', 'visits',
  ],
  status: 'active',
  phone: '+201000000000',
  tax_number: null,
  address: 'الجيزة',
  city: 'giza',
  commercial_register: null,
  industry: null,
  logo_path: null,
  created_at: '2026-11-01T09:00:00+02:00',
  updated_at: '2026-11-01T09:00:00+02:00',
};

const LEAD = {
  id: 'lead-1', tenant_id: TENANT, created_by: USER, owner_id: USER,
  name: 'أحمد سمير', company_name: 'النور للتوريدات', job_title: 'مدير المشتريات',
  phone: '01012345678', whatsapp: '01012345678', email: 'ahmed@example.com',
  city: 'new_cairo', source: 'facebook', status: 'contacted', priority: 'high',
  amount_minor: 500000000, currency: 'EGP', next_follow_up_at: '2026-12-17T16:00:00+02:00',
  lost_reason: null, notes: 'بيدور على ٣ غرف في التجمع.', converted_contact_id: null,
  created_at: '2026-12-02T09:00:00+02:00', updated_at: '2026-12-16T09:00:00+02:00',
};

const PROJECT_ROW = {
  id: PROJECT, tenant_id: TENANT, name: 'كمبوند النيل', developer: 'شركة النيل للتطوير',
  location: 'التجمع الخامس', description: null, cover_path: null, start_date: null,
  created_by: USER, created_at: '2026-10-01T09:00:00+02:00', updated_at: '2026-10-01T09:00:00+02:00',
};

const PROJECT_B = {
  ...PROJECT_ROW, id: 'project-2', name: 'أبراج المعادي', developer: 'شركة المعادي', location: 'المعادي',
};

function unitRow(over) {
  return {
    id: 'unit-1', tenant_id: TENANT, project_id: PROJECT, code: 'A-101',
    unit_type: 'residential', area_sqm: 150, bedrooms: 3, bathrooms: 2, floor: 'الثالث',
    building: 'B2', price_minor: 450000000, currency: 'EGP', status: 'available',
    deal_id: null, notes: 'فيو على الحديقة.', status_changed_at: '2026-12-01T09:00:00+02:00',
    created_by: USER, created_at: '2026-10-02T09:00:00+02:00', updated_at: '2026-12-15T09:00:00+02:00',
    ...over,
  };
}

const UNITS = [
  unitRow({}),
  unitRow({ id: 'unit-2', code: 'A-102', bedrooms: 4, price_minor: 700000000 }),
  unitRow({ id: 'unit-3', code: 'A-103', bedrooms: 2, price_minor: 300000000, area_sqm: 110 }),
  unitRow({ id: 'unit-4', code: 'B-201', project_id: 'project-2', price_minor: 420000000, bedrooms: 3, area_sqm: 140 }),
  unitRow({ id: 'unit-5', code: 'A-104', status: 'reserved' }),
];

const MATCH_CRITERIA = [{
  id: 'criteria-1', tenant_id: TENANT, lead_id: 'lead-1', deal_id: null, contact_id: null,
  project_id: null, district: 'التجمع', budget_from_minor: 400000000, budget_to_minor: 500000000,
  rooms: 3, unit_type: 'residential', note: null, created_by: USER,
  created_at: '2026-12-10T09:00:00+02:00', updated_at: '2026-12-10T09:00:00+02:00',
}];

const ACTIVITIES = [
  { id: 'act-1', tenant_id: TENANT, created_by: USER, assigned_to: USER, lead_id: 'lead-1',
    deal_id: null, contact_id: null, company_id: null, kind: 'call', subject: 'مكالمة تعريفية',
    description: 'اتكلمنا عن ٣ غرف في التجمع.', due_at: '2026-12-11T11:00:00+02:00',
    completed_at: '2026-12-11T11:20:00+02:00', priority: 'medium',
    created_at: '2026-12-11T11:00:00+02:00', updated_at: '2026-12-11T11:00:00+02:00' },
  { id: 'act-2', tenant_id: TENANT, created_by: USER, assigned_to: USER, lead_id: 'lead-1',
    deal_id: null, contact_id: null, company_id: null, kind: 'task', subject: 'أبعت ٣ وحدات مطابقة',
    description: null, due_at: '2026-12-17T18:00:00+02:00', completed_at: null, priority: 'high',
    created_at: '2026-12-15T10:00:00+02:00', updated_at: '2026-12-15T10:00:00+02:00' },
];

const DEAL = {
  id: 'deal-1', tenant_id: TENANT, created_by: USER, owner_id: USER, title: 'وحدة A-101 — كمبوند النيل',
  company_id: null, contact_id: null, lead_id: 'lead-1', stage_id: 'stage-won', priority: 'high',
  amount_minor: 450000000, currency: 'EGP', expected_close_date: '2026-12-24', lost_reason: null,
  notes: null, unit_id: 'unit-1', broker_id: 'broker-1', broker_commission_paid: false,
  broker_commission_paid_at: null, broker_commission_percent: 2, broker_commission_type: 'percent',
  broker_commission_minor: 9000000, created_at: '2026-12-10T09:00:00+02:00',
  updated_at: '2026-12-16T09:00:00+02:00',
};

const STAGES = [
  { id: 'stage-open', tenant_id: TENANT, name: 'تفاوض', position: 10, probability: 40, color: 'sky', is_won: false, is_lost: false, created_by: USER, created_at: '2026-10-01T09:00:00+02:00', updated_at: '2026-10-01T09:00:00+02:00' },
  { id: 'stage-won', tenant_id: TENANT, name: 'تم التعاقد', position: 20, probability: 100, color: 'emerald', is_won: true, is_lost: false, created_by: USER, created_at: '2026-10-01T09:00:00+02:00', updated_at: '2026-10-01T09:00:00+02:00' },
];

const VISITS = [
  { id: 'visit-1', tenant_id: TENANT, unit_id: 'unit-1', lead_id: 'lead-1', contact_id: null,
    title: 'معاينة A-101', scheduled_at: '2026-12-12T12:00:00+02:00', duration_minutes: 30,
    status: 'done', outcome: 'شاف الوحدة وعجبه الدور', notes: null, assigned_to: USER,
    activity_id: null, completed_at: '2026-12-12T12:40:00+02:00', created_by: USER,
    created_at: '2026-12-11T09:00:00+02:00', updated_at: '2026-12-12T12:40:00+02:00' },
  { id: 'visit-2', tenant_id: TENANT, unit_id: 'unit-4', lead_id: 'lead-2', contact_id: null,
    title: 'معاينة B-201', scheduled_at: '2026-12-14T12:00:00+02:00', duration_minutes: 30,
    status: 'done', outcome: 'محتاج يشوف الدور الأعلى', notes: null, assigned_to: USER,
    activity_id: null, completed_at: '2026-12-14T12:40:00+02:00', created_by: USER,
    created_at: '2026-12-13T09:00:00+02:00', updated_at: '2026-12-14T12:40:00+02:00' },
];

const LEADS = [LEAD, { ...LEAD, id: 'lead-2', name: 'منة الله فتحي', status: 'new', next_follow_up_at: null }];

const HOLDS = [
  { id: 'hold-1', tenant_id: TENANT, unit_id: 'unit-1', lead_id: 'lead-1', contact_id: null,
    deal_id: null, customer_name: 'أحمد سمير', customer_phone: '+201012345678',
    expires_at: '2026-12-19T12:00:00+02:00', status: 'active', released_at: null,
    release_reason: null, note: null, created_by: USER,
    created_at: '2026-12-12T13:00:00+02:00', updated_at: '2026-12-12T13:00:00+02:00' },
];

const BROKERS = [
  { id: 'broker-1', tenant_id: TENANT, name: 'وسيط المعادي', phone: '+201111111111', email: null,
    company_name: null, commission_type: 'percent', commission_percent: 2, commission_amount_minor: null,
    notes: null, is_active: true, created_by: USER, created_at: '2026-10-01T09:00:00+02:00',
    updated_at: '2026-10-01T09:00:00+02:00' },
];

const PORTAL_CONNECTIONS = [
  { id: 'conn-1', tenant_id: TENANT, portal: 'property_finder', state: 'connected',
    account_ref: 'agency@rawafed.example', last_error: null, last_synced_at: '2026-12-16T18:20:00+02:00',
    connected_at: '2026-12-15T10:00:00+02:00', connected_by: USER,
    created_at: '2026-12-15T10:00:00+02:00', updated_at: '2026-12-16T18:20:00+02:00' },
  { id: 'conn-2', tenant_id: TENANT, portal: 'olx', state: 'error',
    account_ref: 'rawafed@olx.example', last_error: 'OLX رد: الفيد محتاج تفعيل من فريقهم.',
    last_synced_at: '2026-12-16T18:20:00+02:00', connected_at: '2026-12-15T10:00:00+02:00',
    connected_by: USER, created_at: '2026-12-15T10:00:00+02:00', updated_at: '2026-12-16T18:20:00+02:00' },
  { id: 'conn-3', tenant_id: TENANT, portal: 'aqarmap', state: 'not_connected',
    account_ref: null, last_error: null, last_synced_at: null, connected_at: null, connected_by: null,
    created_at: '2026-12-15T10:00:00+02:00', updated_at: '2026-12-15T10:00:00+02:00' },
];

const UNIT_LISTINGS = [
  { id: 'listing-1', tenant_id: TENANT, unit_id: UNIT, portal: 'property_finder', state: 'published',
    listing_url: 'https://www.propertyfinder.eg/en/listing/123456', external_id: '123456',
    last_error: null, last_synced_at: '2026-12-16T18:20:00+02:00',
    published_title: 'سكني — 3 غرف — 150 م² — كمبوند النيل', published_price_minor: 440000000,
    published_photos: 6, created_by: USER, created_at: '2026-12-15T10:00:00+02:00',
    updated_at: '2026-12-16T18:20:00+02:00' },
  { id: 'listing-2', tenant_id: TENANT, unit_id: UNIT, portal: 'olx', state: 'pending',
    listing_url: null, external_id: null, last_error: null, last_synced_at: null,
    published_title: null, published_price_minor: null, published_photos: null,
    created_by: USER, created_at: '2026-12-15T10:00:00+02:00', updated_at: '2026-12-15T10:00:00+02:00' },
];

const UNIT_PHOTOS = [
  { id: 'p1', tenant_id: TENANT, unit_id: UNIT, path: 'units/1.jpg', position: 10, caption: null,
    created_by: USER, created_at: '2026-12-01T09:00:00+02:00' },
];

const TABLE_ROWS = {
  tenants: [TENANT_ROW],
  leads: LEADS,
  deals: [DEAL],
  activities: ACTIVITIES,
  projects: [PROJECT_ROW, PROJECT_B],
  units: UNITS,
  unit_photos: UNIT_PHOTOS,
  match_criteria: MATCH_CRITERIA,
  pipeline_stages: STAGES,
  unit_visits: VISITS,
  unit_holds: HOLDS,
  brokers: BROKERS,
  portal_connections: PORTAL_CONNECTIONS,
  unit_listings: UNIT_LISTINGS,
  contacts: [],
  companies: [],
  invoices: [],
  quotations: [],
  sales_targets: [],
  custom_fields: [],
  custom_field_values: [],
  activity_log: [],
  subscriptions: [],
  plans: [],
  email_accounts: [],
};

function json(route, body, status = 200) {
  return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
}

async function mockRest(route) {
  const url = new URL(route.request().url());
  const path = url.pathname;
  if (path.includes('/rpc/')) {
    const fn = path.split('/rpc/')[1] ?? '';
    if (fn === 'list_team_members') {
      return json(route, [{ user_id: USER, email: 'sara@rawafed.example', role: 'owner', status: 'active' }]);
    }
    if (fn === 'my_subscription' || fn === 'get_my_subscription') return json(route, null);
    return json(route, []);
  }
  const table = path.split('/').pop() ?? '';
  const rows = TABLE_ROWS[table] ?? [];
  if (route.request().method() !== 'GET') return json(route, rows[0] ?? {});
  const accept = route.request().headers()['accept'] ?? '';
  if (accept.includes('pgrst.object')) return json(route, rows[0] ?? null);
  return json(route, rows);
}

async function prepare(browser, viewport) {
  const context = await browser.newContext({ viewport, locale: 'ar-EG', deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.route('**/rest/v1/**', mockRest);
  await page.route('**/functions/v1/**', (route) =>
    json(route, { ok: true, configured: false, provider: 'gemini', model: null })
  );

  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await page.locator('input[type=email]').fill('crmtest1797339774064@example.com');
  await page.locator('input[type=password]').fill('TestPass123!');
  await page.getByRole('button', { name: 'دخول' }).click();
  await page.waitForURL('**/overview', { timeout: 30_000 });
  return { context, page, errors };
}

async function overflow(page) {
  return page.evaluate(() => ({
    doc: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  }));
}

async function shot(page, name) {
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
  console.log('saved', name);
}

const SCREENS = [
  { path: '/leads/lead-1', name: 'matching' },
  { path: '/reports/developer', name: 'developer' },
  { path: '/settings/portals', name: 'portals' },
  { path: `/units/${UNIT}/listing`, name: 'listing' },
];

const browser = await chromium.launch();

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  const { context, page, errors } = await prepare(browser, viewport);
  const label = viewport.width === 1440 ? '1440' : '390';
  for (const screen of SCREENS) {
    await page.goto(`${BASE}${screen.path}`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(900);
    await shot(page, `${screen.name}-${label}`);
    const over = await overflow(page);
    console.log(`${screen.name}@${label} overflow`, JSON.stringify(over));
  }
  console.log('console errors', errors.length, errors.slice(0, 4));
  await context.close();
}

// Narrow widths, for the horizontal-scroll check only.
{
  const { context, page } = await prepare(browser, { width: 320, height: 780 });
  for (const screen of SCREENS) {
    await page.goto(`${BASE}${screen.path}`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(700);
    const over = await overflow(page);
    console.log(`${screen.name}@320 overflow`, JSON.stringify(over));
    await shot(page, `${screen.name}-320`);
  }
  await context.close();
}

{
  const { context, page } = await prepare(browser, { width: 360, height: 800 });
  for (const screen of SCREENS) {
    await page.goto(`${BASE}${screen.path}`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(700);
    const over = await overflow(page);
    console.log(`${screen.name}@360 overflow`, JSON.stringify(over));
  }
  await context.close();
}

await browser.close();
console.log('done');
