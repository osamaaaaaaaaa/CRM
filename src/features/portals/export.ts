import { supabase } from '../../lib/supabase';
import {
  listingText,
  listingsFeedXml,
  PORTAL_KEYS,
  type ListingFacts,
  type PortalKey,
} from './connectors';

/**
 * The export a tenant uploads to a portal by hand, or keeps as the record of what was sent.
 *
 * A unit photo is stored as a path inside the private `tenant-assets` bucket, so an export
 * that carried those paths carried nothing a portal (or a person) could open. Here each
 * path is resolved to a signed URL before the package is written.
 *
 * Seven days: Property Finder downloads the images from the URLs it is given and needs
 * them to stay valid for at least a week, so a package uploaded today is still usable
 * tomorrow. The package states its own expiry, because a link that dies quietly is worse
 * than one that says when.
 */
export const EXPORT_PHOTO_URL_TTL_SECONDS = 7 * 24 * 60 * 60;

const BUCKET = 'tenant-assets';

export interface PhotoLinks {
  urls: string[];
  missing: number;
}

/**
 * One signed URL per photo path, in the order the photos are in.
 *
 * A path that cannot be signed is counted, not silently dropped: the caller says how many
 * links the package is short, and the package itself carries the number.
 */
export async function createUnitPhotoUrls(paths: readonly string[]): Promise<PhotoLinks> {
  if (paths.length === 0) return { urls: [], missing: 0 };
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrls([...paths], EXPORT_PHOTO_URL_TTL_SECONDS);
  if (error || !data) return { urls: [], missing: paths.length };
  const urls = data.map((entry) => entry.signedUrl).filter((url): url is string => Boolean(url));
  return { urls, missing: paths.length - urls.length };
}

export interface PhotoSummary {
  count: number;
  missing: number;
  /**
   * When the links in this package stop working. Absent when the package carries no links:
   * a unit with no photos has nothing to expire, and saying otherwise would claim a
   * freshness the package does not have.
   */
  urlsExpireAt?: string;
}

function summaryOf(links: PhotoLinks): PhotoSummary {
  const summary: PhotoSummary = { count: links.urls.length, missing: links.missing };
  if (links.urls.length > 0) {
    summary.urlsExpireAt = new Date(Date.now() + EXPORT_PHOTO_URL_TTL_SECONDS * 1000).toISOString();
  }
  return summary;
}

export interface PortalPackage {
  body: string;
  photos: PhotoSummary;
}

/**
 * The package the «حمّل حزمة التصدير» button downloads: the unit's facts with its photos as
 * working URLs, the ad text, and one feed document per portal.
 */
export async function buildPortalPackage(
  facts: ListingFacts,
  photoPaths: readonly string[]
): Promise<PortalPackage> {
  const links = await createUnitPhotoUrls(photoPaths);
  const photos = summaryOf(links);
  const withPhotos: ListingFacts = { ...facts, photoUrls: links.urls };
  const body = JSON.stringify(
    {
      unit: withPhotos,
      ad: listingText(withPhotos),
      photos,
      feeds: Object.fromEntries(
        PORTAL_KEYS.map((portal) => [portal, listingsFeedXml(portal, [withPhotos])])
      ),
    },
    null,
    2
  );
  return { body, photos };
}

export interface PortalFeed {
  body: string;
  missingPhotos: number;
}

/** One portal's feed document, with the same signed photo URLs. */
export async function buildPortalFeed(
  portal: PortalKey,
  facts: ListingFacts,
  photoPaths: readonly string[]
): Promise<PortalFeed> {
  const links = await createUnitPhotoUrls(photoPaths);
  const withPhotos: ListingFacts = { ...facts, photoUrls: links.urls };
  return { body: listingsFeedXml(portal, [withPhotos]), missingPhotos: links.missing };
}
