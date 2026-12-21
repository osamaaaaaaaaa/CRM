import { numberLocale } from '../../lib/locale';
import { t } from '../../i18n';
import { fillTemplate } from '../../lib/template';
/**
 * The connector layer: one unit's own data, turned into the exact shape each portal
 * takes, so the only thing left when a tenant gets a key is the key.
 *
 * What is real and what is not, stated plainly because a fake sync is worse than none:
 *
 *   property_finder — the Enterprise API (api-docs.propertyfinder.net) is a documented
 *     JSON, server-to-server API. A tenant generates an API key and secret in PF Expert
 *     and exchanges them for a Bearer token; the payload below mirrors the listing
 *     object that API documents. This one can be wired the moment the key is pasted.
 *
 *   olx — OLX Group's partner API covers Portugal, Poland and Romania; Egypt is not a
 *     supported site, and Egypt's route is a bulk XML feed that OLX switches on per
 *     agency account. So this connector produces the feed document, and the connection
 *     row stays "needs the portal to enable the feed".
 *
 *   aqarmap — no public write API exists. Same treatment: a feed document, an account
 *     reference, and no claim that anything was published.
 *
 * Every field is taken from the unit and its project. A field the unit does not have is
 * left out of the payload rather than filled with a guess.
 */

export type PortalKey = 'aqarmap' | 'olx' | 'property_finder';

export const PORTAL_KEYS: readonly PortalKey[] = ['aqarmap', 'olx', 'property_finder'];

/** How a portal is reached, which decides what the settings screen asks for. */
export interface PortalRequirement {
  auth: 'oauth2_key_secret' | 'feed_registration' | 'partner_account';
  /** True when a tenant can connect it themselves, with nothing but their own credentials. */
  selfServe: boolean;
  /** Where the tenant gets the credential, in their own words. */
  source: string;
  docsUrl: string;
}

export const PORTAL_REQUIREMENTS: Record<PortalKey, PortalRequirement> = {
  property_finder: {
    auth: 'oauth2_key_secret',
    selfServe: true,
    source: 'PF Expert → Developer Resources → API Credentials (type: API Integration)',
    docsUrl: 'https://api-docs.propertyfinder.net/enterprise-api/index.html',
  },
  olx: {
    auth: 'feed_registration',
    selfServe: false,
    source: 'OLX Egypt agency account, feed switched on by OLX developer support',
    docsUrl: 'https://olx-group.readme.io/docs/getting-started',
  },
  aqarmap: {
    auth: 'partner_account',
    selfServe: false,
    source: 'Aqarmap agency or partner account',
    docsUrl: 'https://www.aqarmap.com.eg/',
  },
};

/** Everything the connectors read, all of it already on the unit and its project. */
export interface ListingFacts {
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
  currency: string;
  status: string;
  notes: string | null;
  photoUrls: string[];
  agencyName: string;
  agencyPhone: string | null;
  downPaymentMinor: number | null;
  installmentsCount: number | null;
}

export interface ListingText {
  title: string;
  description: string;
}

const UNIT_TYPE_WORD = (): Record<string, string> => t.portals.listingText.unitTypes;

const STATUS_WORD = (): Record<string, string> => t.portals.listingText.statuses;

function egp(amountMinor: number): string {
  return new Intl.NumberFormat(numberLocale(), {
    style: 'currency',
    currency: 'EGP',
    maximumFractionDigits: 0,
  }).format(amountMinor / 100);
}

/**
 * The ad title and body, written from the unit's own fields. The title is what a buyer
 * searches for (type, rooms, area, project); the body is the rest of what the record
 * knows, one fact per line, and nothing else.
 */
export function listingText(facts: ListingFacts): ListingText {
  const words = t.portals.listingText;
  const type = (UNIT_TYPE_WORD() as Record<string, string>)[facts.unitType] ?? facts.unitType;
  const parts: string[] = [type];
  if (facts.bedrooms !== null) parts.push(fillTemplate(words.rooms, { count: facts.bedrooms }));
  if (facts.areaSqm !== null) parts.push(fillTemplate(words.area, { value: facts.areaSqm }));
  parts.push(facts.projectName);
  const title = parts.join(' — ').slice(0, 120);

  const lines: string[] = [];
  const location = facts.location
    ? fillTemplate(words.locationSuffix, { location: facts.location })
    : '';
  lines.push(fillTemplate(words.line, { type, project: facts.projectName, location }));
  if (facts.areaSqm !== null) lines.push(fillTemplate(words.areaLine, { value: facts.areaSqm }));
  if (facts.bedrooms !== null) lines.push(fillTemplate(words.roomsLine, { count: facts.bedrooms }));
  if (facts.bathrooms !== null)
    lines.push(fillTemplate(words.bathsLine, { count: facts.bathrooms }));
  if (facts.floor) lines.push(fillTemplate(words.floorLine, { floor: facts.floor }));
  if (facts.building) lines.push(fillTemplate(words.buildingLine, { building: facts.building }));
  lines.push(fillTemplate(words.priceLine, { price: egp(facts.priceMinor) }));
  if (facts.downPaymentMinor !== null && facts.installmentsCount !== null) {
    lines.push(
      fillTemplate(words.downPaymentLine, {
        amount: egp(facts.downPaymentMinor),
        count: facts.installmentsCount,
      })
    );
  }
  lines.push(
    fillTemplate(words.statusLine, {
      status: (STATUS_WORD() as Record<string, string>)[facts.status] ?? facts.status,
    })
  );
  if (facts.developer)
    lines.push(fillTemplate(words.developerLine, { developer: facts.developer }));
  if (facts.notes && facts.notes.trim() !== '') lines.push(facts.notes.trim());

  return { title, description: lines.join('\n') };
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export interface PropertyFinderPayload {
  reference: string;
  purpose: 'sale';
  property_type: string;
  price: { value: number; currency: string };
  size: { value: number; unit: 'sqm' } | null;
  bedrooms: number | null;
  bathrooms: number | null;
  location: { name: string; project: string };
  title: string;
  description: string;
  images: string[];
  agent: { name: string; phone: string | null };
}

/** The listing body the Property Finder Enterprise API documents, field for field. */
export function propertyFinderPayload(facts: ListingFacts): PropertyFinderPayload {
  const text = listingText(facts);
  return {
    reference: facts.code,
    purpose: 'sale',
    property_type: facts.unitType,
    price: { value: Math.round(facts.priceMinor / 100), currency: facts.currency },
    size: facts.areaSqm === null ? null : { value: facts.areaSqm, unit: 'sqm' },
    bedrooms: facts.bedrooms,
    bathrooms: facts.bathrooms,
    location: {
      name: facts.location ?? facts.projectName,
      project: facts.projectName,
    },
    title: text.title,
    description: text.description,
    images: [...facts.photoUrls],
    agent: { name: facts.agencyName, phone: facts.agencyPhone },
  };
}

/**
 * The bulk feed document OLX and Aqarmap both take: one advert per unit, the whole
 * published set in one file, which is how both portals describe their feed imports.
 */
export function listingsFeedXml(portal: PortalKey, rows: readonly ListingFacts[]): string {
  const adverts = rows.map((facts) => {
    const text = listingText(facts);
    const images = facts.photoUrls
      .map((url) => `      <image>${escapeXml(url)}</image>`)
      .join('\n');
    return [
      `  <advert id="${escapeXml(facts.code)}">`,
      `    <portal>${escapeXml(portal)}</portal>`,
      `    <title>${escapeXml(text.title)}</title>`,
      `    <description>${escapeXml(text.description)}</description>`,
      `    <type>${escapeXml(facts.unitType)}</type>`,
      `    <project>${escapeXml(facts.projectName)}</project>`,
      `    <location>${escapeXml(facts.location ?? facts.projectName)}</location>`,
      `    <price currency="${escapeXml(facts.currency)}">${Math.round(facts.priceMinor / 100)}</price>`,
      facts.areaSqm === null ? '' : `    <area unit="sqm">${facts.areaSqm}</area>`,
      facts.bedrooms === null ? '' : `    <bedrooms>${facts.bedrooms}</bedrooms>`,
      facts.bathrooms === null ? '' : `    <bathrooms>${facts.bathrooms}</bathrooms>`,
      `    <status>${escapeXml(facts.status)}</status>`,
      `    <agency>${escapeXml(facts.agencyName)}</agency>`,
      images === '' ? '' : `    <images>\n${images}\n    </images>`,
      '  </advert>',
    ]
      .filter((line) => line !== '')
      .join('\n');
  });

  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    `<listings portal="${escapeXml(portal)}" generated="${new Date().toISOString()}">`,
    ...adverts,
    '</listings>',
  ].join('\n');
}

/** What a listing can be right now, given whether its portal is connected. */
export type ListingState = 'draft' | 'ready' | 'pending' | 'published' | 'paused' | 'error';

export function nextStateFor(connected: boolean, hasListingUrl: boolean): ListingState {
  if (!connected) return 'pending';
  return hasListingUrl ? 'published' : 'ready';
}
