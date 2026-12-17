// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * `supabase/functions/portal-sync` driven through its own handler.
 *
 * The Deno globals are stubbed before the module loads, and the network is a fake that
 * answers the way the database, Storage and Property Finder answer. Nothing here reaches
 * the real project, and no real key is ever used.
 */

const ENV: Record<string, string> = {
  SUPABASE_URL: 'https://proj.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'service-key',
  SUPABASE_ANON_KEY: 'anon-key',
};

const handlers: Array<(request: Request) => Promise<Response>> = [];

interface Call {
  url: string;
  method: string;
  body: string;
}

const calls: Call[] = [];
const dbWrites: Call[] = [];

type Rows = Record<string, Record<string, unknown>[]>;

let rows: Rows = {};
let pfOverrides: Record<string, { status: number; body: unknown }> = {};

function resetRows(): void {
  rows = {
    memberships: [{ tenant_id: 't1', role: 'owner' }],
    units: [
      {
        id: 'u1',
        code: 'A-101',
        project_id: 'p1',
        unit_type: 'residential',
        area_sqm: 150.0,
        bedrooms: 3,
        bathrooms: 2,
        floor: 'الثالث',
        building: 'B2',
        price_minor: 450_000_000,
        currency: 'EGP',
        status: 'available',
        notes: 'فيو على الحديقة.',
      },
    ],
    projects: [
      { name: 'كمبوند النيل', developer: 'شركة النيل للتطوير', location: 'التجمع الخامس' },
    ],
    tenants: [{ name: 'روافد العقارية', phone: '+201000000000' }],
    unit_photos: [{ path: 't1/units/a.jpg' }, { path: 't1/units/b.jpg' }],
    portal_connections: [{ id: 'c1', state: 'connected' }],
    portal_credentials: [{ api_key: 'PF-KEY-1234', api_secret: 'PF-SECRET-5678' }],
    unit_listings: [],
  };
  pfOverrides = {};
  calls.length = 0;
  dbWrites.length = 0;
}

function tableOf(url: string): string {
  const after = url.split('/rest/v1/')[1] ?? '';
  return after.split('?')[0] ?? '';
}

const fakeFetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const method = (init?.method ?? 'GET').toUpperCase();
  const body = typeof init?.body === 'string' ? init.body : '';
  const call: Call = { url, method, body };
  calls.push(call);

  const respond = (payload: unknown, status = 200): Response =>
    new Response(payload === null ? '' : JSON.stringify(payload), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });

  if (url.startsWith('https://proj.supabase.co/auth/v1/user')) return respond({ id: 'user-1' });

  if (url.startsWith('https://proj.supabase.co/storage/v1/object/sign/')) {
    const path = url.split('/object/sign/')[1] ?? '';
    return respond({ signedURL: `/object/sign/${path}?token=sig` });
  }

  if (url.startsWith('https://proj.supabase.co/rest/v1/')) {
    const table = tableOf(url);
    if (method === 'GET') return respond(rows[table] ?? []);
    dbWrites.push(call);
    return respond([]);
  }

  if (url.startsWith('https://atlas.propertyfinder.com')) {
    const key = `${method} ${new URL(url).pathname}`;
    const override = pfOverrides[key];
    if (override) return respond(override.body, override.status);
    if (key === 'POST /v1/auth/token')
      return respond({ accessToken: 'PF-TOKEN-xyz', expiresIn: 1800 });
    if (key === 'GET /v1/locations') return respond({ data: [{ id: 50, name: 'التجمع الخامس' }] });
    if (key === 'GET /v1/users')
      return respond({ data: [{ publicProfile: { id: 9, name: 'روافد' } }] });
    if (key === 'POST /v1/listings') return respond({ id: 'L1' });
    if (key === 'PUT /v1/listings/L1') return respond({ id: 'L1' });
    if (key === 'POST /v1/listings/L1/publish')
      return respond({ id: 'L1', state: { type: 'published', stage: 'published' } });
    if (key === 'POST /v1/listings/L1/unpublish')
      return respond({ id: 'L1', state: { type: 'unpublished' } });
    if (key === 'GET /v1/listings/L1')
      return respond({ id: 'L1', state: { type: 'published', stage: 'published' } });
    return respond({ detail: `unexpected ${key}` }, 500);
  }

  return respond({ detail: `unexpected ${url}` }, 500);
};

vi.stubGlobal('Deno', {
  env: { get: (name: string) => ENV[name] },
  serve: (handler: (request: Request) => Promise<Response>) => {
    handlers.push(handler);
  },
});
vi.stubGlobal('fetch', fakeFetch);

await import('../../../supabase/functions/portal-sync/index');

const handler = handlers[0];

interface HeadersLike {
  get(name: string): string | null;
}

function makeRequest(body: unknown, token: string | null = 'user-token'): Request {
  const headers: HeadersLike = {
    get: (name: string) =>
      name.toLowerCase() === 'authorization' && token ? `Bearer ${token}` : null,
  };
  return { method: 'POST', headers, json: async () => body } as unknown as Request;
}

async function run(body: unknown, token: string | null = 'user-token') {
  if (!handler) throw new Error('the function did not register a handler');
  const response = await handler(makeRequest(body, token));
  const text = await response.text();
  return { status: response.status, body: text === '' ? null : JSON.parse(text), text };
}

function pfCall(method: string, path: string): Call | undefined {
  return calls.find((call) => call.url.includes(path) && call.method === method);
}

function listingWrite(): Record<string, unknown> {
  const write = dbWrites.filter((call) => tableOf(call.url) === 'unit_listings').at(-1);
  return write ? (JSON.parse(write.body) as Record<string, unknown>) : {};
}

function logWrite(): Record<string, unknown> {
  const write = dbWrites.filter((call) => tableOf(call.url) === 'integration_events').at(-1);
  return write ? (JSON.parse(write.body) as Record<string, unknown>) : {};
}

describe('the portal-sync function', () => {
  beforeEach(() => {
    resetRows();
  });

  it('refuses a caller with no bearer', async () => {
    const result = await run({ action: 'publish', unitId: 'u1', portal: 'property_finder' }, null);
    expect(result.status).toBe(401);
    expect(result.body.code).toBe('unauthorized');
    expect(calls.some((call) => call.url.includes('atlas'))).toBe(false);
  });

  it('refuses a role that does not publish', async () => {
    rows.memberships = [{ tenant_id: 't1', role: 'viewer' }];
    const result = await run({ action: 'publish', unitId: 'u1', portal: 'property_finder' });
    expect(result.status).toBe(403);
    expect(result.body.code).toBe('not_allowed');
  });

  it('takes the tenant from memberships, never from the body', async () => {
    await run({ action: 'publish', unitId: 'u1', portal: 'property_finder', tenantId: 'other' });
    const unitRead = calls.find((call) => call.url.includes('/rest/v1/units?'));
    expect(unitRead?.url).toContain('tenant_id=eq.t1');
    expect(calls.some((call) => call.url.includes('other'))).toBe(false);
  });

  it('refuses OLX and Aqarmap with the reason, and calls no portal', async () => {
    for (const portal of ['olx', 'aqarmap']) {
      const result = await run({ action: 'publish', unitId: 'u1', portal });
      expect(result.status).toBe(400);
      expect(result.body.code).toBe('portal_has_no_api');
      expect(String(result.body.message)).toContain('API');
    }
    expect(calls.some((call) => call.url.includes('atlas'))).toBe(false);
    expect(logWrite().status).toBe('ignored');
  });

  it('publishes a Property Finder listing and records it', async () => {
    const result = await run({ action: 'publish', unitId: 'u1', portal: 'property_finder' });

    expect(result.status).toBe(200);
    expect(result.body.ok).toBe(true);
    expect(result.body.state).toBe('published');
    expect(result.body.externalId).toBe('L1');

    const created = pfCall('POST', '/v1/listings');
    expect(created).toBeDefined();
    const body = JSON.parse(created?.body ?? '{}') as Record<string, unknown>;
    expect(body.reference).toBe('A-101');
    expect(body.category).toBe('residential');
    expect(body.type).toBe('apartment');
    expect(body.furnishingType).toBe('unfurnished');
    expect(body.location).toBe(50);
    expect(body.publicProfileId).toBe(9);
    expect(body.size).toBe(150);
    expect(body.bathrooms).toBe(2);
    expect(body.bedrooms).toBe('3');
    expect(body.price).toEqual({ type: 'sale', amounts: { sale: 4_500_000 } });
    expect(body.title).toEqual({ ar: 'سكني — 3 غرف — 150 م² — كمبوند النيل' });
    const media = body.media as { images: { original: string[] } };
    expect(media.images.original).toHaveLength(2);
    expect(media.images.original[0]).toContain(
      '/storage/v1/object/sign/tenant-assets/t1/units/a.jpg'
    );

    expect(pfCall('POST', '/v1/listings/L1/publish')).toBeDefined();

    const write = listingWrite();
    expect(write.state).toBe('published');
    expect(write.external_id).toBe('L1');
    expect(write.tenant_id).toBe('t1');
    expect(write.created_by).toBe('user-1');
    expect(write.published_title).toBe('سكني — 3 غرف — 150 م² — كمبوند النيل');
    expect(write.published_price_minor).toBe(450_000_000);
    expect(write.published_photos).toBe(2);

    const log = logWrite();
    expect(log.kind).toBe('send');
    expect(log.status).toBe('ok');
    expect((log.detail as Record<string, unknown>).external_id).toBe('L1');

    // The secret, the key and the token never come back out.
    for (const secret of ['PF-SECRET-5678', 'PF-KEY-1234', 'PF-TOKEN-xyz']) {
      expect(result.text).not.toContain(secret);
    }
  });

  it('refuses a unit the portal cannot take, naming what is missing', async () => {
    const unit = rows.units?.[0] ?? {};
    rows.units = [{ ...unit, bathrooms: null }];
    const result = await run({ action: 'publish', unitId: 'u1', portal: 'property_finder' });
    expect(result.status).toBe(400);
    expect(result.body.code).toBe('missing_fields');
    expect(String(result.body.message)).toContain('عدد الحمامات');
    expect(calls.some((call) => call.url.includes('atlas'))).toBe(false);
    expect(listingWrite().state).toBe('error');
  });

  it('refuses when the portal has no public profile to publish as', async () => {
    pfOverrides['GET /v1/users'] = { status: 200, body: { data: [] } };
    const result = await run({ action: 'publish', unitId: 'u1', portal: 'property_finder' });
    expect(result.status).toBe(400);
    expect(result.body.code).toBe('profile_not_found');
    expect(pfCall('POST', '/v1/listings')).toBeUndefined();
  });

  it('keeps the portal words when it rejects the create', async () => {
    pfOverrides['POST /v1/listings'] = {
      status: 422,
      body: {
        message: 'Business Validation Error',
        errors: [{ field: 'price', message: 'invalid' }],
      },
    };
    const result = await run({ action: 'publish', unitId: 'u1', portal: 'property_finder' });
    expect(result.status).toBe(400);
    expect(result.body.code).toBe('create_failed');
    expect(String(result.body.message)).toContain('invalid');
  });

  it('does not call a 200 publish "published" when the portal is still reviewing', async () => {
    pfOverrides['POST /v1/listings/L1/publish'] = {
      status: 200,
      body: { id: 'L1', state: { type: 'draft', stage: 'pending' } },
    };
    const result = await run({ action: 'publish', unitId: 'u1', portal: 'property_finder' });
    expect(result.status).toBe(200);
    expect(result.body.state).toBe('ready');
    expect(String(result.body.note)).toContain('تحديث الحالة');
    expect(listingWrite().state).toBe('ready');
  });

  it('pauses a listing that is already published', async () => {
    rows.unit_listings = [
      {
        id: 'l1',
        state: 'published',
        listing_url: null,
        external_id: 'L1',
        portal: 'property_finder',
      },
    ];
    const result = await run({ action: 'pause', unitId: 'u1', portal: 'property_finder' });
    expect(result.status).toBe(200);
    expect(result.body.state).toBe('paused');
    expect(pfCall('POST', '/v1/listings/L1/unpublish')).toBeDefined();
    expect(dbWrites.filter((call) => tableOf(call.url) === 'unit_listings').at(-1)?.url).toContain(
      'id=eq.l1'
    );
  });

  it('refuses to pause something that was never published', async () => {
    const result = await run({ action: 'pause', unitId: 'u1', portal: 'property_finder' });
    expect(result.status).toBe(409);
    expect(result.body.code).toBe('not_published');
  });

  it('reconciles the recorded state from the portal', async () => {
    rows.unit_listings = [
      { id: 'l1', state: 'ready', listing_url: null, external_id: 'L1', portal: 'property_finder' },
    ];
    const result = await run({ action: 'status', unitId: 'u1', portal: 'property_finder' });
    expect(result.status).toBe(200);
    expect(result.body.state).toBe('published');
    expect(listingWrite().state).toBe('published');
  });

  it('marks the connection when the portal rejects the key', async () => {
    pfOverrides['POST /v1/auth/token'] = {
      status: 401,
      body: { detail: 'access denied', title: 'Unauthorized' },
    };
    const result = await run({ action: 'publish', unitId: 'u1', portal: 'property_finder' });
    expect(result.status).toBe(400);
    expect(result.body.code).toBe('portal_auth_failed');
    expect(String(result.body.message)).toContain('access denied');
    const connectionWrite = dbWrites
      .filter((call) => tableOf(call.url) === 'portal_connections')
      .at(-1);
    expect(connectionWrite ? JSON.parse(connectionWrite.body).state : null).toBe('error');
  });

  it('rejects an unknown action before it refuses a portal', async () => {
    const result = await run({ action: 'delete', unitId: 'u1', portal: 'olx' });
    expect(result.status).toBe(400);
    expect(result.body.code).toBe('bad_request');
  });

  it('refuses an unconnected portal before reading a credential', async () => {
    rows.portal_connections = [{ id: 'c1', state: 'not_connected' }];
    const result = await run({ action: 'publish', unitId: 'u1', portal: 'property_finder' });
    expect(result.status).toBe(409);
    expect(result.body.code).toBe('not_connected');
    expect(calls.some((call) => call.url.includes('portal_credentials'))).toBe(false);
  });

  it('asks for the property type when the unit type is too coarse for the portal', async () => {
    const unit = rows.units?.[0] ?? {};
    rows.units = [{ ...unit, unit_type: 'commercial' }];
    const result = await run({ action: 'publish', unitId: 'u1', portal: 'property_finder' });
    expect(result.status).toBe(400);
    expect(result.body.code).toBe('property_type_needed');
    const withType = await run({
      action: 'publish',
      unitId: 'u1',
      portal: 'property_finder',
      propertyType: 'shop',
    });
    expect(withType.status).toBe(200);
    const body = JSON.parse(pfCall('POST', '/v1/listings')?.body ?? '{}') as Record<
      string,
      unknown
    >;
    expect(body.type).toBe('shop');
    expect(body.category).toBe('commercial');
  });
});
