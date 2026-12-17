import { describe, expect, it, vi } from 'vitest';
import type { ListingFacts } from './connectors';

/**
 * The export package: what a tenant downloads and uploads to a portal by hand.
 *
 * The Supabase client is mocked at the storage boundary, so the check is on what the
 * package carries, not on Supabase.
 */

const signCalls: Array<{ paths: string[]; ttl: number }> = [];
let signError = false;

vi.mock('../../lib/supabase', () => ({
  supabase: {
    storage: {
      from: () => ({
        createSignedUrls: async (paths: string[], ttl: number) => {
          signCalls.push({ paths, ttl });
          if (signError) return { data: null, error: { message: 'nope' } };
          return {
            data: paths.map((path) => ({
              path,
              signedUrl: `https://proj.supabase.co/storage/v1/object/sign/tenant-assets/${path}?token=t`,
              error: null,
            })),
            error: null,
          };
        },
      }),
    },
  },
}));

const { buildPortalFeed, buildPortalPackage, EXPORT_PHOTO_URL_TTL_SECONDS } =
  await import('./export');

const FACTS: ListingFacts = {
  code: 'A-101',
  projectName: 'كمبوند النيل',
  developer: null,
  location: 'التجمع الخامس',
  unitType: 'residential',
  bedrooms: 3,
  bathrooms: 2,
  areaSqm: 150,
  floor: null,
  building: null,
  priceMinor: 450_000_000,
  currency: 'EGP',
  status: 'available',
  notes: null,
  photoUrls: [],
  agencyName: 'روافد العقارية',
  agencyPhone: '+201000000000',
  downPaymentMinor: null,
  installmentsCount: null,
};

describe('the export package', () => {
  it('signs every photo path for seven days and puts the URLs in the package', async () => {
    const pkg = await buildPortalPackage(FACTS, ['t1/units/a.jpg', 't1/units/b.jpg']);
    const parsed = JSON.parse(pkg.body) as {
      unit: { photoUrls: string[] };
      photos: { count: number; missing: number; urlsExpireAt: string };
      feeds: Record<string, string>;
      ad: { title: string };
    };

    expect(EXPORT_PHOTO_URL_TTL_SECONDS).toBe(604800);
    expect(signCalls.at(-1)?.ttl).toBe(604800);
    expect(parsed.unit.photoUrls).toHaveLength(2);
    expect(parsed.unit.photoUrls[0]).toContain('t1/units/a.jpg');
    expect(parsed.photos).toMatchObject({ count: 2, missing: 0 });
    const expiresAt = Date.parse(parsed.photos.urlsExpireAt) - Date.now();
    expect(expiresAt).toBeGreaterThan(6.9 * 24 * 3600 * 1000);
    expect(parsed.feeds.olx).toContain('<image>https://proj.supabase.co');
    expect(parsed.feeds.aqarmap).toContain('t1/units/a.jpg');
    expect(parsed.ad.title).toBe('سكني — 3 غرف — 150 م² — كمبوند النيل');
  });

  it('counts the links it could not make instead of dropping them quietly', async () => {
    signError = true;
    const pkg = await buildPortalPackage(FACTS, ['t1/units/a.jpg']);
    const parsed = JSON.parse(pkg.body) as { photos: { count: number; missing: number } };
    expect(parsed.photos).toEqual(expect.objectContaining({ count: 0, missing: 1 }));
    signError = false;
  });

  it('builds one portal feed with the same signed photos', async () => {
    const feed = await buildPortalFeed('olx', FACTS, ['t1/units/a.jpg']);
    expect(feed.body).toContain('<image>https://proj.supabase.co');
    expect(feed.missingPhotos).toBe(0);
  });

  it('does not touch storage when the unit has no photos', async () => {
    const before = signCalls.length;
    const pkg = await buildPortalPackage(FACTS, []);
    expect(signCalls).toHaveLength(before);
    const parsed = JSON.parse(pkg.body) as {
      photos: { count: number; missing: number; urlsExpireAt?: string };
      feeds: Record<string, string>;
    };
    expect(parsed.photos).toMatchObject({ count: 0, missing: 0 });
    // Nothing to expire, so the package does not claim an expiry for links it has none of.
    expect('urlsExpireAt' in parsed.photos).toBe(false);
    expect(parsed.feeds.olx).not.toContain('<image>');
  });
});
