import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import { formatCairoDateTime, formatMoneyEGP } from '../../lib/format';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { useUnitQuery, useUnitPhotosQuery } from '../../features/units/queries';
import { useProjectsQuery } from '../../features/projects/queries';
import { useActiveTenantQuery } from '../../features/settings/api';
import {
  PortalSyncError,
  usePortalConnectionsQuery,
  usePortalSyncAvailabilityQuery,
  usePortalSyncMutation,
  useSaveUnitListingMutation,
  useUnitListingsQuery,
  type PortalSyncAction,
} from '../../features/portals/queries';
import {
  listingText,
  PORTAL_KEYS,
  PORTAL_REQUIREMENTS,
  type ListingFacts,
  type PortalKey,
} from '../../features/portals/connectors';
import { buildPortalFeed, buildPortalPackage } from '../../features/portals/export';
import { formatUnitStatusLabel, formatUnitTypeLabel } from '../../lib/options';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { ArrowBackIcon, CopyIcon, UploadIcon } from '../../components/ui/Icons';
import { useToast } from '../../components/ui/useToast';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';

/** Property Finder's own property types, labelled in Arabic, for a unit the CRM calls «تجاري». */
const PROPERTY_TYPE_OPTIONS = Object.entries(ar.portals.listing.propertyTypes).map(
  ([value, label]) => ({ value, label })
);

function downloadText(fileName: string, body: string, mime: string): void {
  const blob = new Blob([body], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

/**
 * «إعلان الوحدة»: one unit, one card per portal.
 *
 * Each card says what the portal is, whether this tenant is connected to it, what was
 * last sent, what has changed since, and what can be done now. When a portal has no API
 * to publish through, the card says so and the export package is the way out; nothing
 * here claims a listing was published when it was not.
 */
export function UnitListingPage() {
  const { id } = useParams<{ id: string }>();
  const { notify } = useToast();

  const unitQuery = useUnitQuery(id);
  const projectsQuery = useProjectsQuery();
  const photosQuery = useUnitPhotosQuery();
  const tenantQuery = useActiveTenantQuery();
  const connectionsQuery = usePortalConnectionsQuery();
  const listingsQuery = useUnitListingsQuery(id ?? '');
  const saveListing = useSaveUnitListingMutation(id ?? '');
  const syncListing = usePortalSyncMutation(id ?? '');
  // Is the sync function deployed at all? Asked once, before any button is offered.
  const syncAvailability = usePortalSyncAvailabilityQuery();
  const syncReady = syncAvailability.data === true;

  const [urlDraft, setUrlDraft] = useState<Record<string, string>>({});
  const [busyPortal, setBusyPortal] = useState<Record<string, PortalSyncAction | null>>({});
  const [feedback, setFeedback] = useState<Record<string, { text: string; ok: boolean }>>({});
  const [typeDraft, setTypeDraft] = useState<Record<string, string>>({});
  // What the last export could not link, so the screen says it instead of leaving it
  // inside the downloaded file.
  const [photoNotice, setPhotoNotice] = useState<{ missing: number; total: number } | null>(null);

  const unit = unitQuery.data ?? null;
  const project = useMemo(
    () => (projectsQuery.data ?? []).find((row) => row.id === unit?.project_id) ?? null,
    [projectsQuery.data, unit]
  );

  const facts: ListingFacts | null = useMemo(() => {
    if (!unit) return null;
    return {
      code: unit.code,
      projectName: project?.name ?? '',
      developer: project?.developer ?? null,
      location: project?.location ?? null,
      unitType: unit.unit_type,
      bedrooms: unit.bedrooms,
      bathrooms: unit.bathrooms,
      areaSqm: unit.area_sqm === null ? null : Number(unit.area_sqm),
      floor: unit.floor,
      building: unit.building,
      priceMinor: unit.price_minor,
      currency: unit.currency,
      status: unit.status,
      notes: unit.notes,
      photoUrls: [],
      agencyName: tenantQuery.data?.name ?? '',
      agencyPhone: tenantQuery.data?.phone ?? null,
      downPaymentMinor: null,
      installmentsCount: null,
    };
  }, [unit, project, tenantQuery.data]);

  if (unitQuery.isLoading) return <LoadingState />;
  if (unitQuery.isError) {
    if (isPermissionError(unitQuery.error)) return <NoPermissionState />;
    return (
      <ErrorState
        message={mapErrorToArabic(unitQuery.error)}
        onRetry={() => void unitQuery.refetch()}
      />
    );
  }
  if (!unit || !facts) return <NoPermissionState />;

  const text = listingText(facts);
  const unitPhotos = (photosQuery.data ?? []).filter((photo) => photo.unit_id === unit.id);
  const photoCount = unitPhotos.length;
  const photoPaths = unitPhotos.map((photo) => photo.path);
  const listings = listingsQuery.data ?? [];
  const connections = connectionsQuery.data ?? [];

  function listingFor(portal: PortalKey) {
    return listings.find((row) => row.portal === portal) ?? null;
  }

  function isConnected(portal: PortalKey): boolean {
    return (
      (connections.find((row) => row.portal === portal)?.state ?? 'not_connected') === 'connected'
    );
  }

  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(`${text.title}\n\n${text.description}`);
      notify(ar.portals.listing.toastCopied);
    } catch {
      notify(ar.portals.listing.toastCopyFailed);
    }
  };

  /**
   * One button, one call to the sync function. What comes back is what the portal said:
   * its state, its own message when it refuses, and the listing URL when there is one.
   */
  const runSync = async (portal: PortalKey, action: PortalSyncAction) => {
    setBusyPortal((current) => ({ ...current, [portal]: action }));
    setFeedback((current) => {
      const next = { ...current };
      delete next[portal];
      return next;
    });
    try {
      const result = await syncListing.mutateAsync({
        unitId: unit.id,
        portal,
        action,
        propertyType: typeDraft[portal] ?? null,
      });
      const stateWord = (ar.portals.listing.states as Record<string, string>)[result.state];
      setFeedback((current) => ({
        ...current,
        [portal]: { text: result.note ?? stateWord ?? result.state, ok: true },
      }));
      notify(
        action === 'publish'
          ? ar.portals.listing.toastPublished
          : action === 'pause'
            ? ar.portals.listing.toastPaused
            : ar.portals.listing.toastStatus
      );
    } catch (error) {
      const text =
        error instanceof PortalSyncError && error.portalMessage !== null
          ? error.portalMessage
          : ar.portals.listing.errorSyncUnavailable;
      setFeedback((current) => ({ ...current, [portal]: { text, ok: false } }));
      notify(ar.portals.listing.toastSyncFailed);
    } finally {
      setBusyPortal((current) => ({ ...current, [portal]: null }));
    }
  };

  /** The ad's public URL, pasted by hand: recorded on the row, nothing is claimed about it. */
  const saveLink = async (portal: PortalKey) => {
    const existing = listingFor(portal);
    const url = (urlDraft[portal] ?? existing?.listing_url ?? '').trim();
    if (url === '') return;
    try {
      await saveListing.mutateAsync({
        unitId: unit.id,
        portal,
        state: existing?.state ?? 'draft',
        listingUrl: url,
        publishedTitle: existing?.published_title ?? null,
        publishedPriceMinor: existing?.published_price_minor ?? null,
        publishedPhotos: existing?.published_photos ?? 0,
      });
      notify(ar.portals.listing.toastSaved);
    } catch {
      notify(ar.portals.listing.toastSaveFailed);
    }
  };

  const exportFeed = async (portal: PortalKey) => {
    const feed = await buildPortalFeed(portal, facts as ListingFacts, photoPaths);
    downloadText(`${unit.code}-${portal}.xml`, feed.body, 'application/xml');
    setPhotoNotice(
      feed.missingPhotos > 0 ? { missing: feed.missingPhotos, total: photoPaths.length } : null
    );
  };

  const exportPackage = async () => {
    const pkg = await buildPortalPackage(facts as ListingFacts, photoPaths);
    downloadText(`${unit.code}-portal-package.json`, pkg.body, 'application/json');
    setPhotoNotice(
      pkg.photos.missing > 0 ? { missing: pkg.photos.missing, total: photoPaths.length } : null
    );
  };

  const stateLabel = (state: string): string => {
    const labels: Record<string, string> = ar.portals.listing.states;
    return labels[state] ?? state;
  };

  return (
    <section className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to={`/units/${unit.id}`}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 shadow-2xs hover:bg-slate-50"
        >
          <ArrowBackIcon />
          <span>{ar.portals.listing.backToUnit}</span>
        </Link>
        <Button variant="secondary" size="sm" onClick={() => void exportPackage()}>
          <UploadIcon />
          {ar.portals.listing.exportPackage}
        </Button>
      </div>

      <div>
        <h2 className="text-lg font-bold text-slate-900">
          {fillTemplate(ar.portals.listing.title, { code: unit.code })}
        </h2>
        <p className="text-xs text-slate-500">
          {fillTemplate(ar.portals.listing.subtitle, { project: project?.name ?? '—' })}
        </p>
      </div>

      <div className="crm-card rounded-xl p-4 space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-sm font-bold text-slate-900">{text.title}</p>
          <p className="whitespace-nowrap text-sm font-bold tabular-nums text-blue-600">
            {formatMoneyEGP(unit.price_minor)}
          </p>
        </div>
        <p className="whitespace-pre-line break-words text-xs leading-relaxed text-slate-600">
          {text.description}
        </p>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-xs text-slate-600">
            {formatUnitTypeLabel(unit.unit_type)}
          </span>
          <span className="inline-flex items-center rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-xs text-slate-600">
            {formatUnitStatusLabel(unit.status)}
          </span>
          <span className="inline-flex items-center rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-xs text-slate-600">
            {fillTemplate(ar.portals.listing.photoCount, { count: photoCount })}
          </span>
          {photoNotice ? (
            <span className="inline-flex items-center rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-xs text-amber-800">
              {fillTemplate(ar.portals.listing.photosMissing, {
                missing: photoNotice.missing,
                total: photoNotice.total,
              })}
            </span>
          ) : null}
          <Button variant="secondary" size="sm" onClick={() => void copyText()}>
            <CopyIcon />
            {ar.portals.listing.copyAd}
          </Button>
        </div>
      </div>

      <ul className="space-y-3">
        {PORTAL_KEYS.map((portal) => {
          const requirement = PORTAL_REQUIREMENTS[portal];
          const row = listingFor(portal);
          const connected = isConnected(portal);
          const state = row?.state ?? 'draft';
          const titleChanged =
            row?.published_title !== null &&
            row?.published_title !== undefined &&
            row.published_title !== text.title;
          const priceChanged =
            row?.published_price_minor !== null &&
            row?.published_price_minor !== undefined &&
            row.published_price_minor !== unit.price_minor;
          const photosChanged =
            row?.published_photos !== null &&
            row?.published_photos !== undefined &&
            row.published_photos !== photoCount;
          const busyNow = busyPortal[portal] ?? null;
          const said = feedback[portal] ?? null;
          const needsPropertyType = unit.unit_type === 'commercial' && !(typeDraft[portal] ?? '');
          // A publish button is offered only when pressing it can actually publish: the
          // portal has an API, the tenant is connected to it, and the sync function that
          // talks to it is deployed. Otherwise the card says what is missing instead.
          const canSync = requirement.selfServe && connected && syncReady;

          return (
            <li key={portal} className="crm-card min-w-0 rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm font-bold text-slate-900">{ar.portals.names[portal]}</p>
                  <p className="break-words text-xs text-slate-500">
                    {connected ? ar.portals.states.connected : ar.portals.listing.notConnectedHint}
                  </p>
                </div>
                <span
                  className={`inline-flex items-center rounded-md border px-2 py-1 text-xs font-semibold ${
                    state === 'published'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : state === 'error'
                        ? 'border-rose-200 bg-rose-50 text-rose-700'
                        : state === 'paused'
                          ? 'border-amber-200 bg-amber-50 text-amber-800'
                          : 'border-slate-200 bg-slate-50 text-slate-600'
                  }`}
                >
                  {stateLabel(state)}
                </span>
              </div>

              <dl className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                <div className="min-w-0">
                  <dt className="text-slate-400">{ar.portals.lastSyncLabel}</dt>
                  <dd className="font-medium text-slate-800">
                    {row?.last_synced_at
                      ? formatCairoDateTime(row.last_synced_at)
                      : ar.portals.never}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-slate-400">{ar.portals.listing.changedLabel}</dt>
                  <dd className="break-words font-medium text-slate-800">
                    {row?.last_synced_at === null || row?.last_synced_at === undefined
                      ? ar.portals.listing.neverSent
                      : titleChanged || priceChanged || photosChanged
                        ? [
                            titleChanged ? ar.portals.listing.changedTitle : null,
                            priceChanged ? ar.portals.listing.changedPrice : null,
                            photosChanged ? ar.portals.listing.changedPhotos : null,
                          ]
                            .filter(Boolean)
                            .join(ar.common.listSeparator)
                        : ar.portals.listing.noChanges}
                  </dd>
                </div>
              </dl>

              {row?.listing_url ? (
                <a
                  href={row.listing_url}
                  target="_blank"
                  rel="noreferrer"
                  className="block break-all text-xs font-medium text-blue-600 hover:underline"
                  dir="ltr"
                >
                  {row.listing_url}
                </a>
              ) : null}

              {row?.last_error ? (
                <div className="rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1.5">
                  <p className="text-[11px] font-semibold text-rose-700">
                    {ar.portals.listing.portalSays}
                  </p>
                  <p className="break-words text-xs leading-relaxed text-rose-700">
                    {row.last_error}
                  </p>
                </div>
              ) : null}

              {said ? (
                <p
                  className={`break-words rounded-md border px-2.5 py-1.5 text-xs leading-relaxed ${
                    said.ok
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-rose-200 bg-rose-50 text-rose-700'
                  }`}
                >
                  {said.text}
                </p>
              ) : null}

              {portal === 'property_finder' && unit.unit_type === 'commercial' ? (
                <div className="space-y-1">
                  <SearchableSelect
                    label={ar.portals.listing.propertyTypeLabel}
                    value={typeDraft[portal] ?? ''}
                    onChange={(next) => setTypeDraft((current) => ({ ...current, [portal]: next }))}
                    options={PROPERTY_TYPE_OPTIONS}
                    size="sm"
                    disabled={busyNow !== null}
                  />
                  <p className="text-[11px] text-slate-500">
                    {ar.portals.listing.propertyTypeHint}
                  </p>
                </div>
              ) : null}

              {!requirement.selfServe ? (
                <p className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600">
                  {ar.portals.listing.exportOnly}
                </p>
              ) : null}

              {requirement.selfServe && !syncReady ? (
                <p className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs leading-relaxed text-amber-800">
                  {syncAvailability.isLoading
                    ? ar.portals.listing.syncChecking
                    : ar.portals.listing.syncUnavailableHint}
                </p>
              ) : null}

              <Input
                label={ar.portals.listing.urlLabel}
                name={`${portal}-url`}
                dir="ltr"
                value={urlDraft[portal] ?? row?.listing_url ?? ''}
                onChange={(event) =>
                  setUrlDraft((current) => ({ ...current, [portal]: event.target.value }))
                }
              />

              {!requirement.selfServe && row?.listing_url ? (
                <p className="text-[11px] leading-relaxed text-slate-500">
                  {ar.portals.listing.linkRecordedHint}
                </p>
              ) : null}

              <div className="flex flex-wrap items-center gap-2">
                {requirement.selfServe ? (
                  <>
                    <Button
                      size="sm"
                      disabled={!canSync || busyNow !== null || needsPropertyType}
                      onClick={() => void runSync(portal, 'publish')}
                    >
                      {busyNow === 'publish'
                        ? ar.portals.listing.publishBusy
                        : ar.portals.listing.publishOnPortal}
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={
                        !canSync ||
                        busyNow !== null ||
                        row?.external_id === null ||
                        row?.external_id === undefined
                      }
                      onClick={() => void runSync(portal, 'pause')}
                    >
                      {busyNow === 'pause'
                        ? ar.portals.listing.pauseBusy
                        : ar.portals.listing.pause}
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={
                        !canSync ||
                        busyNow !== null ||
                        row?.external_id === null ||
                        row?.external_id === undefined
                      }
                      onClick={() => void runSync(portal, 'status')}
                    >
                      {busyNow === 'status'
                        ? ar.portals.listing.statusBusy
                        : ar.portals.listing.statusButton}
                    </Button>
                  </>
                ) : null}
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={(urlDraft[portal] ?? row?.listing_url ?? '').trim() === ''}
                  onClick={() => void saveLink(portal)}
                >
                  {ar.portals.listing.saveLink}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => void exportFeed(portal)}>
                  <UploadIcon />
                  {ar.portals.listing.exportFeed}
                </Button>
              </div>
            </li>
          );
        })}
      </ul>

      <p className="text-xs leading-relaxed text-slate-400">{ar.portals.listing.footnote}</p>
    </section>
  );
}
