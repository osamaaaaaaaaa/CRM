import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
const destination = process.env.MAIL_SCREENSHOT_DIR ?? '/tmp/rawafed-mail-screens';
await mkdir(destination, { recursive: true });
process.env.VITE_SUPABASE_URL = 'https://crm-local.example';
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'synthetic-browser-check';
const server = await createServer({ server: { host: '127.0.0.1', port: 4187, strictPort: true } });
await server.listen();
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const origin = 'http://127.0.0.1:4187';
const tenant = '12000000-0000-4000-8000-000000000000';
const userId = '13000000-0000-4000-8000-000000000000';
const leadId = '14000000-0000-4000-8000-000000000000';
const companyId = '17000000-0000-4000-8000-000000000000';
const contactId = '18000000-0000-4000-8000-000000000000';
const epoch = Math.floor(Date.now() / 1000);
const now = '2026-12-17T13:30:00.000Z';
const user = {
  id: userId,
  email: 'tester@example.test',
  role: 'authenticated',
  aud: 'authenticated',
  app_metadata: { tenant_id: tenant, tenant_role: 'sales' },
  user_metadata: { full_name: 'محمود سالم' },
  created_at: now,
};
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const session = {
  access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: userId, app_metadata: user.app_metadata, exp: epoch + 3600, iat: epoch, role: 'authenticated' })}.synthetic`,
  refresh_token: 'synthetic-refresh-token',
  expires_at: epoch + 3600,
  expires_in: 3600,
  token_type: 'bearer',
  user,
};
const tenantRow = {
  id: tenant,
  name: 'شركة المثال العقاري',
  slug: 'mail-demo',
  status: 'active',
  business_type: 'real_estate',
  logo_path: null,
  enabled_modules: ['leads', 'email', 'contacts', 'companies'],
  created_at: now,
  updated_at: now,
};
const lead = {
  id: leadId,
  tenant_id: tenant,
  created_by: userId,
  owner_id: null,
  name: 'شركة النور للتوريدات',
  company_name: 'النور للتوريدات',
  job_title: null,
  phone: null,
  whatsapp: null,
  email: 'buyer@example.test',
  city: null,
  source: 'other',
  status: 'contacted',
  priority: 'medium',
  amount_minor: 150000,
  currency: 'EGP',
  next_follow_up_at: null,
  lost_reason: null,
  notes: null,
  converted_contact_id: null,
  created_at: now,
  updated_at: now,
};
const company = {
  id: companyId,
  tenant_id: tenant,
  created_by: userId,
  name: 'شركة المثال للتوريدات',
  logo_path: null,
  phone: null,
  currency: 'EGP',
  annual_revenue_minor: null,
  created_at: now,
  updated_at: now,
};
const contact = {
  id: contactId,
  company_id: companyId,
  tenant_id: tenant,
  created_by: userId,
  name: 'منى سالم',
  email: 'buyer@example.test',
  phone: null,
  whatsapp: null,
  owner_id: null,
  job_title: null,
  created_at: now,
  updated_at: now,
};
const fixtureMessage = {
  id: '15000000-0000-4000-8000-000000000000',
  mailbox: 'pilot.owner@gmail.example',
  from: 'buyer@example.test',
  to: 'pilot.owner@gmail.example',
  subject: 'موعد مراجعة العرض',
  date: now,
  snippet: 'يناسبنا يوم الأحد الساعة 11 صباحًا.',
  body: 'صباح الخير،\nيناسبنا يوم الأحد الساعة 11 صباحًا. ممكن تبعت نسخة العرض المحدثة قبل المكالمة؟',
  canReply: true,
  direction: 'inbound',
};
const errors = [];
const requests = [];
const offered = [];
async function setUp(width, mode) {
  const context = await browser.newContext({
    viewport: { width, height: width > 500 ? 960 : 860 },
    locale: 'ar-EG',
  });
  await context.addInitScript(
    (token) => localStorage.setItem('sb-crm-local-auth-token', JSON.stringify(token)),
    session
  );
  let connected = mode !== 'unavailable';
  let saved = [fixtureMessage];
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://crm-local.example/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': 'GET,POST,OPTIONS',
      'access-control-expose-headers': 'content-range',
    };
    const out = (body, status = 200) => route.fulfill({ json: body, status, headers });
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (url.pathname.startsWith('/auth/v1/token')) return out(session);
    if (url.pathname.startsWith('/auth/v1/user')) return out(user);
    if (url.pathname === '/functions/v1/mail') {
      const call = request.postDataJSON();
      requests.push(call.action);
      if (call.action === 'status')
        return out({
          ok: true,
          configured: mode !== 'unavailable',
          connected,
          address: connected ? 'pilot.owner@gmail.example' : null,
        });
      if (call.action === 'thread') {
        assert.deepEqual(
          [call.kind, call.recordId, call.address],
          [
            mode === 'company' ? 'company' : mode === 'contact' ? 'contact' : 'lead',
            mode === 'company' ? companyId : mode === 'contact' ? contactId : leadId,
            'buyer@example.test',
          ]
        );
        if (mode === 'error') return out({ ok: false, code: 'google_error' }, 502);
        return out({
          ok: true,
          messages: mode === 'empty' ? [] : saved,
          nextCursor: null,
          delayed: false,
        });
      }
      if (call.action === 'send') {
        assert.equal(connected, true);
        assert.equal(call.replyId, fixtureMessage.id);
        offered.push(call.body);
        saved = [
          {
            ...fixtureMessage,
            id: '16000000-0000-4000-8000-000000000000',
            snippet: call.body,
            body: call.body,
            direction: 'outbound',
          },
          ...saved,
        ];
        return out({ ok: true, id: 'synthetic-sent', logged: true });
      }
      if (call.action === 'disconnect') {
        connected = false;
        return out({ ok: true, providerRevoked: true });
      }
    }
    if (url.pathname.startsWith('/rest/v1/rpc/')) return out(null);
    if (url.pathname === '/rest/v1/tenants')
      return out(request.headers().accept?.includes('object') ? tenantRow : [tenantRow]);
    if (url.pathname === '/rest/v1/leads')
      return out(request.headers().accept?.includes('object') ? lead : [lead]);
    if (url.pathname === '/rest/v1/companies')
      return out(request.headers().accept?.includes('object') ? company : [company]);
    if (url.pathname === '/rest/v1/contacts')
      return out(request.headers().accept?.includes('object') ? contact : [contact]);
    if (url.pathname.startsWith('/rest/v1/')) return out([]);
    return out({});
  });
  return { context, page };
}
const width = async (p) =>
  p.evaluate(() => [
    document.documentElement.clientWidth,
    document.documentElement.scrollWidth,
    document.documentElement.dir,
  ]);
const exactWidth = async (p, w) => assert.deepEqual(await width(p), [w, w, 'rtl']);
const shot = (page, name) =>
  page.screenshot({ path: `${destination}/${name}.png`, animations: 'disabled' });
try {
  {
    const { context, page } = await setUp(390, 'connected');
    await page.goto(`${origin}/leads/${leadId}`);
    await page.getByRole('button', { name: 'البريد', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog
      .getByText('موعد مراجعة العرض', { exact: true })
      .click({ timeout: 8000 })
      .catch(async (e) => {
        console.log('dialog', await dialog.innerText(), 'requests', requests, 'errors', errors);
        await shot(page, 'rawafed-mail-debug');
        throw e;
      });
    await dialog
      .getByText('ممكن تبعت نسخة العرض المحدثة قبل المكالمة؟', { exact: false })
      .waitFor();
    await exactWidth(page, 390);
    await shot(page, 'rawafed-mail-record-mobile');
    await dialog.getByRole('button', { name: 'رد', exact: true }).click();
    await dialog.getByLabel('نص الرسالة').fill('تمام، هبعت العرض قبل المكالمة.');
    await shot(page, 'rawafed-mail-reply-mobile');
    await dialog.getByRole('button', { name: 'إرسال', exact: true }).click();
    await page.getByText('اتبعت، واتسجل على سجل العميل.', { exact: true }).waitFor();
    await dialog.getByText('تمام، هبعت العرض قبل المكالمة.', { exact: true }).first().waitFor();
    await page.goto(`${origin}/settings/mail`);
    await page.getByText('pilot.owner@gmail.example', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'افصل الحساب', exact: true }).click();
    await shot(page, 'rawafed-mail-disconnect-mobile');
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'افصل الحساب', exact: true })
      .click();
    await page.getByText('اتفصل الحساب.', { exact: true }).waitFor();
    await page.goto(`${origin}/leads/${leadId}`);
    await page.getByRole('button', { name: 'البريد', exact: true }).click();
    await page
      .getByRole('dialog')
      .getByText('موعد مراجعة العرض', { exact: true })
      .first()
      .waitFor();
    assert.equal(
      await page
        .getByRole('dialog')
        .getByRole('button', { name: 'إيميل جديد', exact: true })
        .count(),
      0
    );
    await context.close();
  }
  {
    const { context, page } = await setUp(1280, 'unavailable');
    await page.goto(`${origin}/settings/mail`);
    await page.getByText('ربط جيميل مش متاح دلوقتي.', { exact: true }).waitFor();
    await exactWidth(page, 1280);
    await shot(page, 'rawafed-mail-settings-desktop');
    await context.close();
  }
  for (const mode of ['contact', 'company']) {
    const { context, page } = await setUp(1280, mode);
    await page.goto(
      mode === 'company' ? `${origin}/companies/${companyId}` : `${origin}/contacts/${contactId}`
    );
    await page.getByRole('button', { name: 'البريد', exact: true }).click();
    const dialog = page.getByRole('dialog');
    if (mode === 'company') {
      await dialog.getByLabel('ابحث باسم جهة الاتصال').fill('منى');
      await dialog.getByRole('button', { name: 'بحث', exact: true }).click();
      await dialog.getByRole('button', { name: 'منى سالم', exact: true }).click();
      assert.equal(await dialog.getByText('buyer@example.test').count(), 0);
    }
    await dialog.getByText('موعد مراجعة العرض', { exact: true }).click();
    await exactWidth(page, 1280);
    if (mode === 'company') await shot(page, 'rawafed-mail-company-desktop');
    await context.close();
  }
  for (const mode of ['empty', 'error']) {
    const { context, page } = await setUp(1280, mode);
    await page.goto(`${origin}/leads/${leadId}`);
    await page.getByRole('button', { name: 'البريد', exact: true }).click();
    await page
      .getByText(
        mode === 'empty' ? 'مفيش رسايل متسجلة على السجل ده.' : 'مش عارفين نجيب الرسايل دلوقتي.',
        { exact: true }
      )
      .waitFor();
    await exactWidth(page, 1280);
    if (mode === 'empty') await shot(page, 'rawafed-mail-empty-desktop');
    await context.close();
  }
  assert.deepEqual(offered, ['تمام، هبعت العرض قبل المكالمة.']);
  assert.deepEqual(errors, []);
  console.log(
    'PASS RTL at 390 and 1280; lead/contact/company records, reply, exactly one synthetic send, disconnected history, unavailable/empty/error views.'
  );
  console.log('Mail actions:', requests.join(', '));
} finally {
  await browser.close();
  await server.close();
}
