import { describe, expect, it } from 'vitest';
import {
  listingText,
  listingsFeedXml,
  nextStateFor,
  PORTAL_KEYS,
  PORTAL_REQUIREMENTS,
  propertyFinderPayload,
  type ListingFacts,
} from './connectors';

const FACTS: ListingFacts = {
  code: 'A-101',
  projectName: 'كمبوند النيل',
  developer: 'شركة النيل للتطوير',
  location: 'التجمع الخامس',
  unitType: 'residential',
  bedrooms: 3,
  bathrooms: 2,
  areaSqm: 150,
  floor: 'الثالث',
  building: 'B2',
  priceMinor: 450_000_000,
  currency: 'EGP',
  status: 'available',
  notes: 'فيو على الحديقة.',
  photoUrls: ['https://cdn.example.com/1.jpg', 'https://cdn.example.com/2.jpg'],
  agencyName: 'روافد العقارية',
  agencyPhone: '+201000000000',
  downPaymentMinor: 90_000_000,
  installmentsCount: 24,
};

const EMPTY: ListingFacts = {
  ...FACTS,
  bedrooms: null,
  bathrooms: null,
  areaSqm: null,
  floor: null,
  building: null,
  notes: null,
  location: null,
  developer: null,
  photoUrls: [],
  downPaymentMinor: null,
  installmentsCount: null,
};

describe('listingText', () => {
  it('writes the title from the unit, not from a template about the unit', () => {
    expect(listingText(FACTS).title).toBe('سكني — 3 غرف — 150 م² — كمبوند النيل');
  });

  it('leaves out a fact the unit does not have instead of writing a dash', () => {
    const text = listingText(EMPTY);
    expect(text.title).toBe('سكني — كمبوند النيل');
    expect(text.description).not.toContain('غرف النوم');
    expect(text.description).not.toContain('الحمامات');
    expect(text.description).not.toContain('الدور');
  });

  it('states the price, the payment plan and the availability it was given', () => {
    const text = listingText(FACTS);
    expect(text.description).toContain('السعر');
    expect(text.description).toContain('مقدم');
    expect(text.description).toContain('24');
    expect(text.description).toContain('متاحة');
  });
});

describe('propertyFinderPayload', () => {
  it('carries the documented listing fields, with the price in whole pounds', () => {
    const payload = propertyFinderPayload(FACTS);
    expect(payload.reference).toBe('A-101');
    expect(payload.purpose).toBe('sale');
    expect(payload.price.value).toBe(4_500_000);
    expect(payload.price.currency).toBe('EGP');
    expect(payload.size).toEqual({ value: 150, unit: 'sqm' });
    expect(payload.location.project).toBe('كمبوند النيل');
    expect(payload.images).toHaveLength(2);
    expect(payload.agent.phone).toBe('+201000000000');
  });

  it('sends no size at all when the unit has no area', () => {
    expect(propertyFinderPayload(EMPTY).size).toBeNull();
  });
});

describe('listingsFeedXml', () => {
  it('is a whole document with one advert per unit', () => {
    const xml = listingsFeedXml('olx', [FACTS, { ...FACTS, code: 'A-102' }]);
    expect(xml.startsWith('<?xml version="1.0" encoding="utf-8"?>')).toBe(true);
    expect(xml.match(/<advert /g)).toHaveLength(2);
    expect(xml).toContain('id="A-101"');
    expect(xml).toContain('id="A-102"');
    expect(xml.trimEnd().endsWith('</listings>')).toBe(true);
  });

  it('escapes what the record holds so a stray character cannot break the file', () => {
    const xml = listingsFeedXml('aqarmap', [{ ...FACTS, notes: 'شقة & <فيو> "مميز"' }]);
    expect(xml).toContain('&amp;');
    expect(xml).toContain('&lt;فيو&gt;');
    expect(xml).not.toContain('<فيو>');
  });

  it('names the portal the file is for', () => {
    expect(listingsFeedXml('aqarmap', [FACTS])).toContain('portal="aqarmap"');
  });
});

describe('portal requirements', () => {
  it('says which portal a tenant can connect themselves and which needs the portal', () => {
    expect(PORTAL_REQUIREMENTS.property_finder.selfServe).toBe(true);
    expect(PORTAL_REQUIREMENTS.property_finder.auth).toBe('oauth2_key_secret');
    expect(PORTAL_REQUIREMENTS.olx.selfServe).toBe(false);
    expect(PORTAL_REQUIREMENTS.aqarmap.selfServe).toBe(false);
    expect(PORTAL_KEYS).toHaveLength(3);
  });
});

describe('nextStateFor', () => {
  it('queues a listing while the portal is not connected', () => {
    expect(nextStateFor(false, false)).toBe('pending');
  });

  it('marks it ready when connected, and published once it has a URL', () => {
    expect(nextStateFor(true, false)).toBe('ready');
    expect(nextStateFor(true, true)).toBe('published');
  });
});
