/**
 * `portal-sync` — the server half of publishing a unit to a property portal.
 *
 * The screen records what a tenant wants; this function is the only thing that talks to a
 * portal. It follows the same shape as `supabase/functions/integrations/index.ts`:
 *
 *   1. The bearer is checked against `/auth/v1/user`, then the tenant and the caller's
 *      role are read from `memberships`. Neither ever comes from the request body, so a
 *      caller cannot publish into another company's portal account.
 *   2. The portal credential lives in `public.portal_credentials`, which has no grant and
 *      no policy for `anon` or `authenticated` (see
 *      supabase/migrations/20261217130000_portals_and_unit_listings.sql). This function
 *      reads it with the service key, uses it, and never returns it: a response carries
 *      the listing's state and the portal's own words, nothing else.
 *   3. The outcome lands on the `unit_listings` row (state, external id, URL, last error,
 *      last sync) and in `integration_events`, so the owner can read what actually
 *      happened instead of a friendly summary.
 *
 * What each portal can actually do — the same split the connector layer states:
 *
 *   property_finder  The Enterprise API (api-docs.propertyfinder.net) is a real
 *                    server-to-server JSON API. The key and secret become a Bearer JWT at
 *                    POST /v1/auth/token, then the listing is created (POST /v1/listings),
 *                    updated (PUT /v1/listings/{id}), published
 *                    (POST /v1/listings/{id}/publish) and paused
 *                    (POST /v1/listings/{id}/unpublish). Publishing is asynchronous: a 200
 *                    means the request was accepted, not that the ad is live, which is why
 *                    `status` exists to reconcile it afterwards.
 *
 *   aqarmap          No public write API. Refused here, honestly, with the reason.
 *   olx              OLX Group's partner API covers Portugal, Poland and Romania; Egypt is
 *                    a bulk XML feed switched on per agency by OLX. Refused here.
 *
 * Routes (POST, all of them)
 *   { action: 'publish', unitId, portal }   create the listing if it has never been
 *                                           created, otherwise update it, then publish
 *   { action: 'pause',   unitId, portal }   unpublish it, keeping the listing on the portal
 *   { action: 'status',  unitId, portal }   read the portal's own state and record it
 *
 * Optional on `publish`, only for property_finder, because these are Property Finder's own
 * catalogue ids and the CRM does not hold them:
 *   locationId       the location-tree id the listing sits under
 *   publicProfileId  the PF Expert public profile the listing is published as
 *   propertyType     the portal's property type (apartment, villa, office-space, …)
 *   furnishingType   unfurnished | semi-furnished | furnished
 * When they are absent this function resolves them from the portal (one unambiguous match
 * only) and refuses rather than guessing when the match is ambiguous.
 *
 * Deploy: `supabase functions deploy portal-sync` (JWT verification stays on; every route
 * needs a signed-in member).
 *
 * Environment: SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY, provided by
 * the platform. PROPERTY_FINDER_API_BASE is optional and only for a test gateway.
 */

interface DenoRuntime {
  env: { get(name: string): string | undefined };
  serve(handler: (request: Request) => Promise<Response>): void;
}

const runtime = (globalThis as unknown as { Deno: DenoRuntime }).Deno;

function env(name: string): string | undefined {
  try {
    return runtime.env.get(name);
  } catch {
    return undefined;
  }
}

const SUPABASE_URL = env('SUPABASE_URL') ?? '';
const SERVICE_KEY = env('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const ANON_KEY = env('SUPABASE_ANON_KEY') ?? '';
const PF_BASE = env('PROPERTY_FINDER_API_BASE') ?? 'https://atlas.propertyfinder.com';
const TIMEOUT_MS = 25_000;

/** The private bucket unit photos live in. */
const BUCKET = 'tenant-assets';
/**
 * Property Finder downloads an image from the URL it is given and needs that URL to stay
 * valid for at least 7 days (Enterprise API, Image Requirements). Seven days it is.
 */
const PHOTO_URL_TTL_SECONDS = 7 * 24 * 60 * 60;
/** A portal ad does not want fifty photos, and each one is a signed-URL round trip. */
const MAX_PHOTOS = 10;

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

type Json = Record<string, unknown>;
type Portal = 'aqarmap' | 'olx' | 'property_finder';
type ListingState = 'draft' | 'ready' | 'pending' | 'published' | 'paused' | 'error';

const PORTALS: Portal[] = ['aqarmap', 'olx', 'property_finder'];

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

function fail(code: string, message: string, status = 400, extra: Json = {}): Response {
  return json({ ok: false, code, message, ...extra }, status);
}

class SyncError extends Error {
  readonly code: string;
  readonly status: number;
  readonly extra: Json;

  constructor(code: string, message: string, status = 400, extra: Json = {}) {
    super(message);
    this.code = code;
    this.status = status;
    this.extra = extra;
  }
}

function asRecord(value: unknown): Json | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  return value as Json;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function text(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

function num(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const raw = text(value);
  if (raw === '') return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

function int(value: unknown): number | null {
  const parsed = num(value);
  return parsed === null ? null : Math.trunc(parsed);
}

async function fetchJson(
  url: string,
  init: RequestInit
): Promise<{ status: number; body: unknown; raw: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    const raw = await response.text();
    let body: unknown = null;
    try {
      body = raw === '' ? null : JSON.parse(raw);
    } catch {
      body = null;
    }
    return { status: response.status, body, raw };
  } finally {
    clearTimeout(timer);
  }
}

/* ------------------------------------------------------------------ store */

async function rest(path: string, init: RequestInit = {}): Promise<unknown> {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...(init.headers ?? {}),
    },
  });
  const raw = await response.text();
  if (!response.ok) {
    throw new SyncError('db_error', `قاعدة البيانات رفضت الطلب (${response.status}).`, 500, {
      detail: raw.slice(0, 400),
    });
  }
  return raw === '' ? null : (JSON.parse(raw) as unknown);
}

async function restRows(path: string): Promise<Json[]> {
  const rows = await rest(path);
  return Array.isArray(rows) ? rows.map(asRecord).filter((row): row is Json => row !== null) : [];
}

async function restOne(path: string): Promise<Json | null> {
  const rows = await restRows(path);
  return rows[0] ?? null;
}

interface Session {
  userId: string;
  tenantId: string;
  role: string;
}

async function currentSession(request: Request): Promise<Session | null> {
  const header = request.headers.get('Authorization') ?? '';
  if (!header.toLowerCase().startsWith('bearer ')) return null;
  const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: ANON_KEY || header.slice(7), Authorization: header },
  });
  if (!response.ok) return null;
  const user = asRecord(await response.json());
  const userId = text(user?.id);
  if (!userId) return null;

  const membership = await restOne(
    `memberships?select=tenant_id,role&user_id=eq.${userId}&status=eq.active&limit=1`
  );
  const tenantId = text(membership?.tenant_id);
  if (!tenantId) return null;
  return { userId, tenantId, role: text(membership?.role) };
}

/**
 * Who may push a unit to a portal. An owner or an admin connected the credential, so both
 * can use it; a salesperson publishes the units they sell; support and viewer read only.
 */
function canPublish(session: Session): boolean {
  return session.role === 'owner' || session.role === 'admin' || session.role === 'sales';
}

/* ------------------------------------------------------------------ rows */

interface UnitRow {
  id: string;
  code: string;
  projectId: string;
  unitType: string;
  areaSqm: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  floor: string | null;
  building: string | null;
  priceMinor: number;
  currency: string;
  status: string;
  notes: string | null;
}

interface ProjectRow {
  name: string;
  developer: string | null;
  location: string | null;
}

interface ConnectionRow {
  id: string;
  state: string;
}

interface ListingRow {
  id: string;
  state: string;
  listingUrl: string | null;
  externalId: string | null;
}

async function getUnit(tenantId: string, unitId: string): Promise<UnitRow | null> {
  const row = await restOne(`units?select=*&id=eq.${unitId}&tenant_id=eq.${tenantId}&limit=1`);
  if (!row) return null;
  return {
    id: text(row.id),
    code: text(row.code),
    projectId: text(row.project_id),
    unitType: text(row.unit_type),
    areaSqm: num(row.area_sqm),
    bedrooms: int(row.bedrooms),
    bathrooms: int(row.bathrooms),
    floor: text(row.floor) || null,
    building: text(row.building) || null,
    priceMinor: int(row.price_minor) ?? 0,
    currency: text(row.currency) || 'EGP',
    status: text(row.status),
    notes: text(row.notes) || null,
  };
}

async function getProject(tenantId: string, projectId: string): Promise<ProjectRow> {
  const row = await restOne(
    `projects?select=name,developer,location&id=eq.${projectId}&tenant_id=eq.${tenantId}&limit=1`
  );
  return {
    name: text(row?.name),
    developer: text(row?.developer) || null,
    location: text(row?.location) || null,
  };
}

async function getTenant(tenantId: string): Promise<{ name: string; phone: string | null }> {
  const row = await restOne(`tenants?select=name,phone&id=eq.${tenantId}&limit=1`);
  return { name: text(row?.name), phone: text(row?.phone) || null };
}

async function getPhotoPaths(tenantId: string, unitId: string): Promise<string[]> {
  const rows = await restRows(
    `unit_photos?select=path&unit_id=eq.${unitId}&tenant_id=eq.${tenantId}` +
      `&order=position.asc&limit=${MAX_PHOTOS}`
  );
  return rows.map((row) => text(row.path)).filter((path) => path !== '');
}

async function getConnection(tenantId: string, portal: Portal): Promise<ConnectionRow | null> {
  const row = await restOne(
    `portal_connections?select=id,state&tenant_id=eq.${tenantId}&portal=eq.${portal}&limit=1`
  );
  if (!row) return null;
  return { id: text(row.id), state: text(row.state) };
}

/**
 * The only place a portal key is read. `portal_credentials` has no grant and no policy for
 * a signed-in browser, so the service key here is the whole reason the table can exist.
 */
async function getCredential(
  connectionId: string
): Promise<{ apiKey: string; apiSecret: string } | null> {
  const row = await restOne(
    `portal_credentials?select=api_key,api_secret&connection_id=eq.${connectionId}&limit=1`
  );
  if (!row) return null;
  const apiKey = text(row.api_key);
  const apiSecret = text(row.api_secret);
  if (apiKey === '' || apiSecret === '') return null;
  return { apiKey, apiSecret };
}

async function getListing(
  tenantId: string,
  unitId: string,
  portal: Portal
): Promise<ListingRow | null> {
  const row = await restOne(
    `unit_listings?select=*&tenant_id=eq.${tenantId}&unit_id=eq.${unitId}` +
      `&portal=eq.${portal}&limit=1`
  );
  if (!row) return null;
  return {
    id: text(row.id),
    state: text(row.state),
    listingUrl: text(row.listing_url) || null,
    externalId: text(row.external_id) || null,
  };
}

interface ListingPatch {
  state: ListingState;
  externalId?: string | null;
  listingUrl?: string | null;
  lastError?: string | null;
  publishedTitle?: string | null;
  publishedPriceMinor?: number | null;
  publishedPhotos?: number | null;
}

/**
 * The listing row. Written with the service key, because the function's own database calls
 * carry no user JWT — so `created_by` is set from the authenticated caller, where the
 * column's `auth.uid()` default would be null.
 */
async function saveListing(
  session: Session,
  unitId: string,
  portal: Portal,
  existingId: string | null,
  patch: ListingPatch
): Promise<void> {
  const row: Json = {
    state: patch.state,
    last_synced_at: new Date().toISOString(),
  };
  if (patch.externalId !== undefined) row.external_id = patch.externalId;
  if (patch.listingUrl !== undefined) row.listing_url = patch.listingUrl;
  if (patch.lastError !== undefined) row.last_error = patch.lastError;
  if (patch.publishedTitle !== undefined) row.published_title = patch.publishedTitle;
  if (patch.publishedPriceMinor !== undefined) {
    row.published_price_minor = patch.publishedPriceMinor;
  }
  if (patch.publishedPhotos !== undefined) row.published_photos = patch.publishedPhotos;

  if (existingId !== null) {
    await rest(`unit_listings?id=eq.${existingId}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify(row),
    });
    return;
  }
  await rest('unit_listings', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({
      ...row,
      tenant_id: session.tenantId,
      unit_id: unitId,
      portal,
      created_by: session.userId,
    }),
  });
}

async function touchConnection(
  connectionId: string,
  patch: { state?: string; lastError?: string | null; synced?: boolean }
): Promise<void> {
  const body: Json = {};
  if (patch.state !== undefined) body.state = patch.state;
  if (patch.lastError !== undefined) body.last_error = patch.lastError;
  if (patch.synced === true) body.last_synced_at = new Date().toISOString();
  if (Object.keys(body).length === 0) return;
  await rest(`portal_connections?id=eq.${connectionId}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify(body),
  });
}

/**
 * One row per attempt in `integration_events`, the tenant's integration log.
 *
 * `kind` is a closed set in a migration that is already committed (`connect`, `test`,
 * `disconnect`, `send`, `receive`, `payment_link`, `payment_callback`, `eta_submit`,
 * `accounting_push`, `webhook`). A portal push is an outbound send to a provider, so it
 * logs as `send` and `detail` names the portal and the action. A distinct
 * `portal_publish` kind needs its own migration.
 */
async function logEvent(
  tenantId: string,
  status: 'ok' | 'error' | 'ignored',
  message: string | null,
  detail: Json
): Promise<void> {
  try {
    await rest('integration_events', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({
        tenant_id: tenantId,
        integration_id: null,
        kind: 'send',
        status,
        message: message === null ? null : message.slice(0, 800),
        detail,
      }),
    });
  } catch {
    // The log is evidence, not a dependency: a failed log write must not fail the action.
  }
}

/* ------------------------------------------------------------------ photos */

/**
 * A unit photo is a path inside the private bucket. A portal fetches an image from a URL,
 * so each path becomes a signed URL that outlives the portal's 7-day processing window.
 */
async function signedPhotoUrl(path: string): Promise<string | null> {
  const encoded = path
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  const response = await fetchJson(`${SUPABASE_URL}/storage/v1/object/sign/${BUCKET}/${encoded}`, {
    method: 'POST',
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ expiresIn: PHOTO_URL_TTL_SECONDS }),
  });
  if (response.status !== 200) return null;
  const signed = text(asRecord(response.body)?.signedURL);
  if (signed === '') return null;
  return signed.startsWith('http') ? signed : `${SUPABASE_URL}/storage/v1${signed}`;
}

async function signedPhotoUrls(paths: string[]): Promise<string[]> {
  const urls: string[] = [];
  for (const path of paths) {
    const url = await signedPhotoUrl(path);
    if (url !== null) urls.push(url);
  }
  return urls;
}

/* ------------------------------------------------------------------ the ad */

/** Everything the ad is written from, all of it already on the unit and its project. */
interface ListingFacts {
  code: string;
  projectName: string;
  developer: string | null;
  location: string | null;
  unitType: string;
  bedrooms: number | null;
  bathrooms: number | null;
  areaSqm: number | null;
  floor: string | null;
  building: string | null;
  priceMinor: number;
  status: string;
  notes: string | null;
  photoUrls: string[];
  agencyName: string;
}

const UNIT_TYPE_WORD: Record<string, string> = {
  residential: 'سكني',
  commercial: 'تجاري',
  administrative: 'إداري',
};

const STATUS_WORD: Record<string, string> = {
  available: 'متاحة',
  reserved: 'محجوزة',
  contracted: 'متعاقد عليها',
  sold: 'مبيعة',
};

function egp(amountMinor: number): string {
  return new Intl.NumberFormat('ar-EG-u-nu-latn', {
    style: 'currency',
    currency: 'EGP',
    maximumFractionDigits: 0,
  }).format(amountMinor / 100);
}

/**
 * The ad title and body, written from the unit's own fields — the same text
 * `src/features/portals/connectors.ts` writes, so the screen, the exported feed and the
 * published ad say the same thing. Duplicated rather than imported because an edge
 * function deploys on its own and must not reach into `src/`.
 */
function listingText(facts: ListingFacts): { title: string; description: string } {
  const type = UNIT_TYPE_WORD[facts.unitType] ?? facts.unitType;
  const parts: string[] = [type];
  if (facts.bedrooms !== null) parts.push(`${facts.bedrooms} غرف`);
  if (facts.areaSqm !== null) parts.push(`${facts.areaSqm} م²`);
  parts.push(facts.projectName);
  const title = parts.join(' — ').slice(0, 120);

  const lines: string[] = [];
  lines.push(`${type} في ${facts.projectName}${facts.location ? ` — ${facts.location}` : ''}.`);
  if (facts.areaSqm !== null) lines.push(`المساحة: ${facts.areaSqm} م².`);
  if (facts.bedrooms !== null) lines.push(`غرف النوم: ${facts.bedrooms}.`);
  if (facts.bathrooms !== null) lines.push(`الحمامات: ${facts.bathrooms}.`);
  if (facts.floor) lines.push(`الدور: ${facts.floor}.`);
  if (facts.building) lines.push(`المبنى: ${facts.building}.`);
  lines.push(`السعر: ${egp(facts.priceMinor)}.`);
  lines.push(`الحالة: ${STATUS_WORD[facts.status] ?? facts.status}.`);
  if (facts.developer) lines.push(`المطور: ${facts.developer}.`);
  if (facts.notes && facts.notes.trim() !== '') lines.push(facts.notes.trim());

  return { title, description: lines.join('\n') };
}

/* ------------------------------------------------------------------ property finder */

/**
 * Property Finder's property type, from the CRM's three unit types.
 *
 * The CRM records residential / commercial / administrative and nothing finer. So a
 * residential unit goes up as an apartment and an administrative one as an office space;
 * a "commercial" unit could be a shop, a warehouse or a clinic, and publishing one as the
 * other is worse than asking, so it needs the caller to name the type.
 */
const PF_PROPERTY_TYPE: Record<string, string> = {
  residential: 'apartment',
  administrative: 'office-space',
};

const PF_CATEGORY: Record<string, 'residential' | 'commercial'> = {
  residential: 'residential',
  commercial: 'commercial',
  administrative: 'commercial',
};

/** The `type` values the Enterprise API documents, verbatim. */
const PF_PROPERTY_TYPES: readonly string[] = [
  'apartment',
  'villa',
  'townhouse',
  'twin-house',
  'duplex',
  'penthouse',
  'ivilla',
  'palace',
  'chalet',
  'cabin',
  'bungalow',
  'compound',
  'whole-building',
  'full-floor',
  'half-floor',
  'roof',
  'office-space',
  'business-center',
  'co-working-space',
  'shop',
  'retail',
  'show-room',
  'restaurant',
  'cafeteria',
  'clinic',
  'medical-facility',
  'warehouse',
  'factory',
  'land',
  'farm',
  'rest-house',
  'hotel-apartment',
  'staff-accommodation',
  'labor-camp',
  'bulk-sale-unit',
  'bulk-rent-unit',
];

const PF_FURNISHING: readonly string[] = ['unfurnished', 'semi-furnished', 'furnished'];

interface PfIds {
  locationId: number;
  publicProfileId: number;
  propertyType: string;
  furnishingType: string;
}

interface PfBody {
  reference: string;
  publicProfileId: number;
  location: number;
  category: 'residential' | 'commercial';
  type: string;
  furnishingType: string;
  price: { type: 'sale'; amounts: { sale: number } };
  size: number;
  bedrooms?: string;
  bathrooms: number;
  title: { ar: string };
  description: { ar: string };
  media: { images: { original: string[] } };
}

/**
 * The body the Enterprise API documents for a sale listing: `category`, `type`,
 * `furnishingType`, `price` with `amounts.sale`, `size`, `bathrooms`, `title`,
 * `description`, `media.images.original`, `location`, `reference` and `publicProfileId`.
 * A field the unit does not have is left out rather than filled with a guess.
 *
 * `title` and `description` carry `ar` only: the ad text this CRM writes is Arabic, and the
 * API accepts either language in those objects.
 */
function propertyFinderBody(facts: ListingFacts, ids: PfIds): PfBody {
  const ad = listingText(facts);
  const body: PfBody = {
    reference: facts.code,
    publicProfileId: ids.publicProfileId,
    location: ids.locationId,
    category: PF_CATEGORY[facts.unitType] ?? 'residential',
    type: ids.propertyType,
    furnishingType: ids.furnishingType,
    price: { type: 'sale', amounts: { sale: Math.round(facts.priceMinor / 100) } },
    size: facts.areaSqm ?? 0,
    bathrooms: facts.bathrooms ?? 0,
    title: { ar: ad.title },
    description: { ar: ad.description },
    media: { images: { original: [...facts.photoUrls] } },
  };
  // The portal's bedrooms field is an enum of "studio" and "1".."30"; a zero-bedroom unit
  // is a studio there. No bedrooms on the record means no bedrooms in the body.
  if (facts.bedrooms !== null)
    body.bedrooms = facts.bedrooms === 0 ? 'studio' : String(facts.bedrooms);
  return body;
}

/**
 * The key and secret become a Bearer JWT. Nothing about them leaves this function: the
 * token lives in a local variable for the length of one request.
 */
async function pfToken(apiKey: string, apiSecret: string): Promise<string> {
  const response = await fetchJson(`${PF_BASE}/v1/auth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ apiKey, apiSecret }),
  });
  const accessToken = text(asRecord(response.body)?.accessToken);
  if (response.status !== 200 || accessToken === '') {
    throw new SyncError(
      'portal_auth_failed',
      `بروبرتي فايندر رفضت المفاتيح: ${pfMessage(response.body, response.status)}`,
      400
    );
  }
  return accessToken;
}

/** The portal's own words about a failure, never a summary that hides them. */
function pfMessage(body: unknown, status: number): string {
  const record = asRecord(body);
  const errors = asArray(record?.errors)
    .map((item) => {
      const error = asRecord(item);
      return [text(error?.field), text(error?.message)].filter(Boolean).join(': ');
    })
    .filter((line) => line !== '');
  const parts = [
    text(record?.message),
    text(record?.detail),
    text(record?.title),
    ...errors,
  ].filter((part) => part !== '');
  return parts.length === 0 ? `HTTP ${status}` : parts.join(' — ').slice(0, 600);
}

async function pfCall(
  token: string,
  method: string,
  path: string,
  body?: unknown
): Promise<{ status: number; body: unknown }> {
  const response = await fetchJson(`${PF_BASE}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: response.status, body: response.body };
}

interface Candidate {
  id: number;
  name: string;
}

function candidatesOf(value: unknown, withName: (row: Json) => Candidate | null): Candidate[] {
  return asArray(value)
    .map(asRecord)
    .map((row) => (row === null ? null : withName(row)))
    .filter((row): row is Candidate => row !== null);
}

/**
 * The location id, from Property Finder's own location tree. One unambiguous match is
 * used; no match, or several, is a refusal that names what came back — a listing under the
 * wrong location is a wrong listing, not a cosmetic problem.
 */
async function resolveLocationId(token: string, term: string): Promise<number> {
  const search = encodeURIComponent(term);
  const response = await pfCall(token, 'GET', `/v1/locations?search=${search}&perPage=10`);
  if (response.status !== 200) {
    throw new SyncError(
      'location_lookup_failed',
      `مش عارفين نسأل البوابة عن الموقع «${term}»: ${pfMessage(response.body, response.status)}`
    );
  }
  const record = asRecord(response.body);
  const matches = candidatesOf(record?.data ?? record?.items, (row) => {
    const id = int(row.id);
    return id === null ? null : { id, name: text(row.name) };
  });
  const onlyMatch = matches.length === 1 ? matches[0] : undefined;
  if (onlyMatch) return onlyMatch.id;
  if (matches.length === 0) {
    throw new SyncError(
      'location_not_found',
      `الموقع «${term}» مش موجود في شجرة مواقع البوابة. صحّح موقع المشروع، أو ابعت locationId من شجرة البوابة.`
    );
  }
  throw new SyncError(
    'location_ambiguous',
    `الموقع «${term}» ليه ${matches.length} احتمال على البوابة: ` +
      `${matches.map((match) => `${match.name} (${match.id})`).join('، ')}. ` +
      'اختار واحد وابعته في locationId.',
    400,
    { candidates: matches }
  );
}

/** The public profile the ad is published as: the PF Expert identity behind the account. */
async function resolvePublicProfileId(token: string): Promise<number> {
  const response = await pfCall(token, 'GET', '/v1/users?page=1&perPage=100&status=active');
  if (response.status !== 200) {
    throw new SyncError(
      'profile_lookup_failed',
      `مش عارفين نقرا حسابات البوابة: ${pfMessage(response.body, response.status)}`
    );
  }
  const record = asRecord(response.body);
  const profiles = candidatesOf(record?.data ?? record?.items, (row) => {
    const profile = asRecord(row.publicProfile);
    const id = int(profile?.id);
    if (id === null) return null;
    return { id, name: text(profile?.name) || text(row.firstName) };
  });
  const onlyProfile = profiles.length === 1 ? profiles[0] : undefined;
  if (onlyProfile) return onlyProfile.id;
  if (profiles.length === 0) {
    throw new SyncError(
      'profile_not_found',
      'مفيش Public Profile على حساب البوابة ده، والإعلان لازم ينتشر باسم حساب. اعمل Public Profile في PF Expert، أو ابعت publicProfileId.'
    );
  }
  throw new SyncError(
    'profile_ambiguous',
    `الحساب فيه ${profiles.length} Public Profile: ` +
      `${profiles.map((profile) => `${profile.name} (${profile.id})`).join('، ')}. ` +
      'اختار واحد وابعته في publicProfileId.',
    400,
    { candidates: profiles }
  );
}

/** What the unit still has to have before the portal can take it. */
function missingFields(facts: ListingFacts): string[] {
  const missing: string[] = [];
  if (facts.code === '') missing.push('كود الوحدة (المرجع على البوابة)');
  if (facts.projectName === '') missing.push('اسم المشروع');
  if (facts.areaSqm === null || facts.areaSqm <= 0) missing.push('المساحة بالمتر');
  if (facts.bathrooms === null) missing.push('عدد الحمامات');
  if (facts.priceMinor <= 0) missing.push('السعر');
  if (facts.photoUrls.length === 0) missing.push('صورة واحدة على الأقل للوحدة');
  return missing;
}

/* ------------------------------------------------------------------ actions */

interface SyncRequest {
  unitId: string;
  portal: Portal;
  locationId: number | null;
  publicProfileId: number | null;
  propertyType: string | null;
  furnishingType: string | null;
}

function readRequest(body: Json): SyncRequest {
  const unitId = text(body.unitId);
  if (unitId === '') throw new SyncError('bad_request', 'مفيش وحدة محددة.', 400);
  const portal = text(body.portal) as Portal;
  if (!PORTALS.includes(portal)) {
    throw new SyncError('bad_portal', 'البوابة المطلوبة مش معروفة.', 400);
  }
  const propertyType = text(body.propertyType);
  const furnishingType = text(body.furnishingType);
  if (propertyType !== '' && !PF_PROPERTY_TYPES.includes(propertyType)) {
    throw new SyncError('bad_request', `نوع العقار «${propertyType}» مش من أنواع البوابة.`, 400);
  }
  if (furnishingType !== '' && !PF_FURNISHING.includes(furnishingType)) {
    throw new SyncError('bad_request', `حالة الفرش «${furnishingType}» مش من حالات البوابة.`, 400);
  }
  return {
    unitId,
    portal,
    locationId: int(body.locationId),
    publicProfileId: int(body.publicProfileId),
    propertyType: propertyType === '' ? null : propertyType,
    furnishingType: furnishingType === '' ? null : furnishingType,
  };
}

/** The public shape of a result: state and the portal's own words, never a credential. */
function outcome(
  request: SyncRequest,
  action: string,
  listing: { externalId: string | null; listingUrl: string | null },
  state: string,
  lastError: string | null,
  note: string | null
): Json {
  return {
    ok: true,
    portal: request.portal,
    unitId: request.unitId,
    action,
    state,
    externalId: listing.externalId,
    listingUrl: listing.listingUrl,
    lastError,
    note,
    syncedAt: new Date().toISOString(),
  };
}

/**
 * A portal with no publish API a tenant can connect to is refused, in the portal's own
 * terms, and the refusal is logged. Nothing is written to the listing row: an ad was not
 * created, so the row must not say one was.
 */
async function refusePortal(
  session: Session,
  request: SyncRequest,
  verb: string
): Promise<Response> {
  const reason =
    request.portal === 'olx'
      ? 'أوليكس مصر مالهاش API نشر: OLX Group بتغطي البرتغال وبولندا ورومانيا، ومصر بتمشي بفيد XML بيتفعّل من فريق أوليكس لحساب الوكالة. النظام بيجهّز ملف الفيد، والنشر بيتم عندهم.'
      : 'عقار ماب مالهاش API نشر عام. النشر بيتم بحساب وكالة عندهم أو برفع ملف جاهز من حسابكم.';
  await logEvent(session.tenantId, 'ignored', reason, {
    portal: request.portal,
    action: verb,
    unit_id: request.unitId,
    reason: 'no_publish_api',
  });
  return fail('portal_has_no_api', reason, 400, { portal: request.portal });
}

async function requireConnection(
  session: Session,
  portal: Portal
): Promise<{ connection: ConnectionRow; credential: { apiKey: string; apiSecret: string } }> {
  const connection = await getConnection(session.tenantId, portal);
  if (!connection || connection.state !== 'connected') {
    throw new SyncError(
      'not_connected',
      'البوابة مش متصلة من إعدادات الشركة. اربطها بمفتاحها الأول وبعدها انشر.',
      409
    );
  }
  const credential = await getCredential(connection.id);
  if (!credential) {
    throw new SyncError(
      'not_connected',
      'المفتاح أو السر مش محفوظين للبوابة دي. أعد ربط البوابة بمفاتيحها.',
      409
    );
  }
  return { connection, credential };
}

/**
 * A key the portal rejects is the connection's problem, not the unit's, so the connection
 * row says so in the portal's own words — that is what the settings screen shows.
 */
async function tokenFor(
  connection: ConnectionRow,
  credential: { apiKey: string; apiSecret: string }
): Promise<string> {
  try {
    return await pfToken(credential.apiKey, credential.apiSecret);
  } catch (error) {
    if (error instanceof SyncError) {
      await touchConnection(connection.id, { state: 'error', lastError: error.message });
    }
    throw error;
  }
}

async function buildFacts(session: Session, unit: UnitRow): Promise<ListingFacts> {
  const [project, tenant, photoPaths] = await Promise.all([
    getProject(session.tenantId, unit.projectId),
    getTenant(session.tenantId),
    getPhotoPaths(session.tenantId, unit.id),
  ]);
  return {
    code: unit.code,
    projectName: project.name,
    developer: project.developer,
    location: project.location,
    unitType: unit.unitType,
    bedrooms: unit.bedrooms,
    bathrooms: unit.bathrooms,
    areaSqm: unit.areaSqm,
    floor: unit.floor,
    building: unit.building,
    priceMinor: unit.priceMinor,
    status: unit.status,
    notes: unit.notes,
    photoUrls: await signedPhotoUrls(photoPaths),
    agencyName: tenant.name,
  };
}

/** The portal's own state word, read without inventing one. */
function stateFromPortal(value: unknown): ListingState | null {
  const state = asRecord(value);
  if (!state) return null;
  const word = `${text(state.type)} ${text(state.stage)}`.toLowerCase();
  if (word.includes('unpublish') || word.includes('pause')) return 'paused';
  if (word.includes('publish')) return 'published';
  if (word.includes('draft')) return 'ready';
  return null;
}

/** Why the portal will not publish, in its own words. */
function stateReasons(value: unknown): string {
  const state = asRecord(value);
  return asArray(state?.reasons)
    .map((item) => {
      const reason = asRecord(item);
      return text(reason?.ar) || text(reason?.en) || text(item);
    })
    .filter((line) => line !== '')
    .join(' — ')
    .slice(0, 600);
}

async function handlePublish(session: Session, request: SyncRequest): Promise<Response> {
  const unit = await getUnit(session.tenantId, request.unitId);
  if (!unit) throw new SyncError('unit_not_found', 'الوحدة مش موجودة في شركتك.', 404);

  const { connection, credential } = await requireConnection(session, request.portal);
  const existing = await getListing(session.tenantId, unit.id, request.portal);
  const facts = await buildFacts(session, unit);

  const missing = missingFields(facts);
  if (missing.length > 0) {
    const message = `الوحدة ناقصها قبل النشر: ${missing.join('، ')}.`;
    await saveListing(session, unit.id, request.portal, existing?.id ?? null, {
      state: 'error',
      externalId: existing?.externalId ?? null,
      listingUrl: existing?.listingUrl ?? null,
      lastError: message,
    });
    await logEvent(session.tenantId, 'error', message, {
      portal: request.portal,
      action: 'publish',
      unit_id: unit.id,
      reason: 'missing_fields',
      fields: missing,
    });
    return fail('missing_fields', message, 400, { fields: missing });
  }

  const token = await tokenFor(connection, credential);
  const locationId =
    request.locationId !== null && request.locationId > 0
      ? request.locationId
      : await resolveLocationId(token, facts.location ?? facts.projectName);
  const publicProfileId =
    request.publicProfileId !== null && request.publicProfileId > 0
      ? request.publicProfileId
      : await resolvePublicProfileId(token);
  const propertyType = request.propertyType ?? PF_PROPERTY_TYPE[unit.unitType] ?? '';
  if (propertyType === '') {
    throw new SyncError(
      'property_type_needed',
      'نوع الوحدة «تجاري» على النظام، والبوابة عايزة النوع بالتفصيل (محل، مخزن، عيادة…). ابعت propertyType.',
      400,
      { candidates: PF_PROPERTY_TYPES }
    );
  }

  const body = propertyFinderBody(facts, {
    locationId,
    publicProfileId,
    propertyType,
    furnishingType: request.furnishingType ?? 'unfurnished',
  });

  let externalId = existing?.externalId ?? '';
  if (externalId === '') {
    const created = await pfCall(token, 'POST', '/v1/listings', body);
    if (created.status !== 200 && created.status !== 201) {
      throw new SyncError(
        'create_failed',
        `البوابة رفضت إنشاء الإعلان: ${pfMessage(created.body, created.status)}`,
        400
      );
    }
    const createdBody = asRecord(created.body);
    externalId = text(asRecord(createdBody?.data)?.id) || text(createdBody?.id);
    if (externalId === '') {
      throw new SyncError(
        'create_failed',
        'البوابة قبلت الطلب من غير ما ترجّع رقم إعلان، فمش قادرين نكمّل النشر.',
        502
      );
    }
  } else {
    const updated = await pfCall(token, 'PUT', `/v1/listings/${externalId}`, body);
    if (updated.status !== 200 && updated.status !== 204) {
      throw new SyncError(
        'update_failed',
        `البوابة رفضت تعديل الإعلان: ${pfMessage(updated.body, updated.status)}`,
        400
      );
    }
  }

  const published = await pfCall(token, 'POST', `/v1/listings/${externalId}/publish`);
  if (published.status !== 200) {
    throw new SyncError(
      'publish_failed',
      `البوابة رفضت النشر: ${pfMessage(published.body, published.status)}`,
      400
    );
  }

  const portalState = asRecord(published.body)?.state;
  const reasons = stateReasons(portalState);
  const ad = listingText(facts);

  if (reasons !== '') {
    const message = `البوابة قبلت الطلب بس مش هتنشر الإعلان: ${reasons}`;
    await saveListing(session, unit.id, request.portal, existing?.id ?? null, {
      state: 'error',
      externalId,
      listingUrl: existing?.listingUrl ?? null,
      lastError: message,
      publishedTitle: ad.title,
      publishedPriceMinor: unit.priceMinor,
      publishedPhotos: facts.photoUrls.length,
    });
    await touchConnection(connection.id, { lastError: message });
    await logEvent(session.tenantId, 'error', message, {
      portal: request.portal,
      action: 'publish',
      unit_id: unit.id,
      external_id: externalId,
      reason: 'publish_rejected',
    });
    return fail('publish_rejected', message, 400, { externalId });
  }

  /**
   * Publishing is asynchronous: a 200 means the request was accepted. The row says
   * "published" only when the portal's own state says so; otherwise it stays "ready" and
   * `status` reconciles it once the portal has finished.
   */
  const state = stateFromPortal(portalState) ?? 'ready';
  const note =
    state === 'published'
      ? null
      : 'البوابة قبلت طلب النشر، والمراجعة عندها لسه شغالة. استخدم «تحديث الحالة» بعد شوية.';
  await saveListing(session, unit.id, request.portal, existing?.id ?? null, {
    state,
    externalId,
    listingUrl: existing?.listingUrl ?? null,
    lastError: null,
    publishedTitle: ad.title,
    publishedPriceMinor: unit.priceMinor,
    publishedPhotos: facts.photoUrls.length,
  });
  await touchConnection(connection.id, { state: 'connected', lastError: null, synced: true });
  await logEvent(session.tenantId, 'ok', note ?? 'تم إرسال الإعلان ونشره.', {
    portal: request.portal,
    action: 'publish',
    unit_id: unit.id,
    external_id: externalId,
    location_id: locationId,
    public_profile_id: publicProfileId,
    property_type: propertyType,
    photos: facts.photoUrls.length,
  });

  return json(
    outcome(
      request,
      'publish',
      { externalId, listingUrl: existing?.listingUrl ?? null },
      state,
      null,
      note
    )
  );
}

async function handlePause(session: Session, request: SyncRequest): Promise<Response> {
  const unit = await getUnit(session.tenantId, request.unitId);
  if (!unit) throw new SyncError('unit_not_found', 'الوحدة مش موجودة في شركتك.', 404);
  const { connection, credential } = await requireConnection(session, request.portal);
  const existing = await getListing(session.tenantId, unit.id, request.portal);
  if (!existing?.externalId) {
    throw new SyncError(
      'not_published',
      'الوحدة دي معملهاش إعلان على البوابة دي، فمفيش حاجة تتوقف.',
      409
    );
  }

  const token = await tokenFor(connection, credential);
  const paused = await pfCall(token, 'POST', `/v1/listings/${existing.externalId}/unpublish`);
  if (paused.status !== 200) {
    throw new SyncError(
      'pause_failed',
      `البوابة رفضت إيقاف الإعلان: ${pfMessage(paused.body, paused.status)}`,
      400
    );
  }

  await saveListing(session, unit.id, request.portal, existing.id, {
    state: 'paused',
    externalId: existing.externalId,
    listingUrl: existing.listingUrl,
    lastError: null,
  });
  await touchConnection(connection.id, { state: 'connected', lastError: null, synced: true });
  await logEvent(session.tenantId, 'ok', 'تم إيقاف الإعلان على البوابة.', {
    portal: request.portal,
    action: 'pause',
    unit_id: unit.id,
    external_id: existing.externalId,
  });
  return json(outcome(request, 'pause', existing, 'paused', null, null));
}

/** Reads the portal's state for a listing that is already there, and records it. */
async function handleStatus(session: Session, request: SyncRequest): Promise<Response> {
  const unit = await getUnit(session.tenantId, request.unitId);
  if (!unit) throw new SyncError('unit_not_found', 'الوحدة مش موجودة في شركتك.', 404);
  const { connection, credential } = await requireConnection(session, request.portal);
  const existing = await getListing(session.tenantId, unit.id, request.portal);
  if (!existing?.externalId) {
    throw new SyncError('not_published', 'الوحدة دي معملهاش إعلان على البوابة دي لسه.', 409);
  }

  const token = await tokenFor(connection, credential);
  const response = await pfCall(token, 'GET', `/v1/listings/${existing.externalId}`);
  if (response.status !== 200) {
    const message = `مش عارفين نقرا حالة الإعلان: ${pfMessage(response.body, response.status)}`;
    await saveListing(session, unit.id, request.portal, existing.id, {
      state: 'error',
      externalId: existing.externalId,
      listingUrl: existing.listingUrl,
      lastError: message,
    });
    await logEvent(session.tenantId, 'error', message, {
      portal: request.portal,
      action: 'status',
      unit_id: unit.id,
      external_id: existing.externalId,
    });
    return fail('status_failed', message, 400);
  }

  const portalState = asRecord(response.body)?.state;
  const state = stateFromPortal(portalState);
  if (state === null) {
    // An unrecognised state word is reported, not mapped onto something plausible.
    const message = 'البوابة رجّعت حالة مش معروفة للنظام، فالحالة المسجلة زي ما هي.';
    await logEvent(session.tenantId, 'ignored', message, {
      portal: request.portal,
      action: 'status',
      unit_id: unit.id,
      external_id: existing.externalId,
      raw_state: portalState ?? null,
    });
    return json(outcome(request, 'status', existing, existing.state, null, message));
  }

  const reasons = stateReasons(portalState);
  await saveListing(session, unit.id, request.portal, existing.id, {
    state,
    externalId: existing.externalId,
    listingUrl: existing.listingUrl,
    lastError: reasons === '' ? null : reasons,
  });
  await touchConnection(connection.id, { state: 'connected', lastError: null, synced: true });
  await logEvent(session.tenantId, 'ok', null, {
    portal: request.portal,
    action: 'status',
    unit_id: unit.id,
    external_id: existing.externalId,
    state,
  });
  return json(outcome(request, 'status', existing, state, reasons === '' ? null : reasons, null));
}

/* ------------------------------------------------------------------ router */

runtime.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });
  if (request.method !== 'POST') return fail('bad_request', 'POST only', 405);

  let session: Session | null;
  try {
    session = await currentSession(request);
  } catch {
    session = null;
  }
  if (!session) return fail('unauthorized', 'محتاج تسجيل دخول بعضو من الشركة.', 401);
  if (!canPublish(session)) {
    return fail(
      'not_allowed',
      'نشر الإعلانات على البوابات لمالك الشركة أو الأدمن أو المبيعات.',
      403
    );
  }

  let body: Json;
  try {
    body = asRecord(await request.json()) ?? {};
  } catch {
    body = {};
  }

  let action: SyncRequest | null = null;
  try {
    action = readRequest(body);
    const verb = text(body.action);

    // The two portals with no connectable publish API are refused before anything reads a
    // credential: there is nothing to authenticate against.
    if (verb !== 'publish' && verb !== 'pause' && verb !== 'status') {
      return fail('bad_request', 'طلب غير معروف.', 400);
    }
    if (action.portal !== 'property_finder') return await refusePortal(session, action, verb);

    switch (verb) {
      case 'publish':
        return await handlePublish(session, action);
      case 'pause':
        return await handlePause(session, action);
      default:
        return await handleStatus(session, action);
    }
  } catch (error) {
    if (error instanceof SyncError) {
      await logEvent(session.tenantId, 'error', error.message, {
        portal: action?.portal ?? null,
        action: text(body.action),
        unit_id: action?.unitId ?? null,
        code: error.code,
        ...error.extra,
      });
      // The log keeps the database's own words; the response does not echo them back.
      const publicExtra: Json = { ...error.extra };
      delete publicExtra.detail;
      return fail(error.code, error.message, error.status, publicExtra);
    }
    const message = error instanceof Error ? error.message : 'unknown error';
    return fail('portal_error', `حصل خطأ أثناء المزامنة: ${message}`, 500);
  }
});
