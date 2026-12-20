import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDate, formatCairoDateTime, formatMoneyEGP } from '../../lib/format';
import { formatUnitTypeLabel, UNIT_STATUS_OPTIONS } from '../../lib/options';
import { useUnitPhotosQuery, useUnitQuery } from '../../features/units/queries';
import { useUpdateUnitMutation, useDeleteUnitMutation } from '../../features/units/mutations';
import { useProjectsQuery } from '../../features/projects/queries';
import { useDealsQuery } from '../../features/deals/queries';
import { useTenantImageUrlQuery } from '../../features/storage/api';
import { UnitStatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { useToast } from '../../components/ui/useToast';
import {
  ArrowBackIcon,
  DealsIcon,
  EditIcon,
  ProjectsIcon,
  SendIcon,
  TrashIcon,
} from '../../components/ui/Icons';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';

function GalleryImage({ path, className }: { path: string; className: string }) {
  const urlQuery = useTenantImageUrlQuery(path);
  const url = urlQuery.data ?? null;

  if (!url) {
    return <div className={`${className} animate-pulse bg-slate-100`} />;
  }
  return <img src={url} alt="" className={className} />;
}

export function UnitDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { notify } = useToast();

  const unitQuery = useUnitQuery(id);
  const photosQuery = useUnitPhotosQuery();
  const projectsQuery = useProjectsQuery();
  const dealsQuery = useDealsQuery();
  const updateUnit = useUpdateUnitMutation();
  const deleteUnit = useDeleteUnitMutation();
  const [deleteOpen, setDeleteOpen] = useState(false);

  const unit = unitQuery.data;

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
  if (!unit) return <NoPermissionState />;

  const project = (projectsQuery.data ?? []).find((item) => item.id === unit.project_id) ?? null;
  const photos = (photosQuery.data ?? [])
    .filter((photo) => photo.unit_id === unit.id)
    .sort((a, b) => a.position - b.position);
  const coverPhoto = photos[0] ?? null;
  const linkedDeal = unit.deal_id
    ? ((dealsQuery.data ?? []).find((deal) => deal.id === unit.deal_id) ?? null)
    : null;

  async function handleStatusChange(nextStatus: string) {
    if (!unit || nextStatus === unit.status) return;
    try {
      await updateUnit.mutateAsync({ id: unit.id, patch: { status: nextStatus } });
      notify(ar.common.toastStatusUpdated);
    } catch (error) {
      notify(mapErrorToArabic(error, 'save'));
    }
  }

  async function handleDelete() {
    if (!unit) return;
    try {
      await deleteUnit.mutateAsync(unit.id);
      notify(ar.common.toastDeleted);
      navigate('/units', { replace: true });
    } catch (error) {
      // A unit a deal or a hold points at is refused by the database; say why instead of
      // leaving the confirm dialog to close on nothing.
      setDeleteOpen(false);
      notify(mapErrorToArabic(error, 'save'));
    }
  }

  return (
    <section className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/units"
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 shadow-2xs hover:bg-slate-50 hover:text-slate-900"
        >
          <ArrowBackIcon />
          <span>{ar.units.backToUnits}</span>
        </Link>
        <div className="flex items-center gap-2">
          <Button variant="secondary" onClick={() => navigate(`/units/${unit.id}/listing`)}>
            <SendIcon />
            {ar.portals.listing.openButton}
          </Button>
          <Button variant="secondary" onClick={() => navigate(`/units/${unit.id}/edit`)}>
            <EditIcon />
            {ar.common.edit}
          </Button>
          <Button variant="danger" onClick={() => setDeleteOpen(true)}>
            <TrashIcon />
            {ar.common.delete}
          </Button>
        </div>
      </div>

      <div className="crm-card animate-card-rise space-y-4 rounded-xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900">
                {ar.units.codeLabel}: {unit.code}
              </h2>
              <UnitStatusBadge status={unit.status} />
            </div>
            <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
              <ProjectsIcon className="h-3.5 w-3.5" />
              {project ? (
                <Link to={`/projects/${project.id}`} className="hover:text-blue-600">
                  {project.name}
                </Link>
              ) : (
                '—'
              )}
              <span>·</span>
              <span>{formatUnitTypeLabel(unit.unit_type)}</span>
              {unit.building ? (
                <>
                  <span>·</span>
                  <span>{unit.building}</span>
                </>
              ) : null}
            </p>
          </div>
          <p className="text-lg font-bold text-slate-900">{formatMoneyEGP(unit.price_minor)}</p>
        </div>

        {coverPhoto ? (
          <div className="space-y-2">
            <GalleryImage
              path={coverPhoto.path}
              className="h-56 w-full rounded-lg border border-slate-200 object-cover"
            />
            {photos.length > 1 ? (
              <div className="flex flex-wrap gap-2">
                {photos.slice(1).map((photo) => (
                  <GalleryImage
                    key={photo.id}
                    path={photo.path}
                    className="h-16 w-20 rounded-md border border-slate-200 object-cover"
                  />
                ))}
              </div>
            ) : null}
          </div>
        ) : (
          <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50/60 p-4 text-xs text-slate-500">
            {ar.units.photosEmpty}
          </p>
        )}

        <dl className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
          <div>
            <dt className="text-slate-500">{ar.units.areaLabel}</dt>
            <dd className="font-semibold text-slate-900">
              {unit.area_sqm === null ? '—' : `${unit.area_sqm} ${ar.units.areaSuffix}`}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">{ar.units.bedroomsLabel}</dt>
            <dd className="font-semibold text-slate-900">
              {unit.bedrooms === null ? '—' : `${unit.bedrooms} ${ar.units.roomsSuffix}`}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">{ar.units.bathroomsLabel}</dt>
            <dd className="font-semibold text-slate-900">
              {unit.bathrooms === null ? '—' : `${unit.bathrooms} ${ar.units.bathsSuffix}`}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">{ar.units.floorLabel}</dt>
            <dd className="font-semibold text-slate-900">{unit.floor ?? '—'}</dd>
          </div>
          <div>
            <dt className="text-slate-500">{ar.units.buildingLabel}</dt>
            <dd className="font-semibold text-slate-900">{unit.building ?? '—'}</dd>
          </div>
          <div>
            <dt className="text-slate-500">{ar.units.lastStatusChange}</dt>
            <dd className="font-semibold text-slate-900">
              {formatCairoDateTime(unit.status_changed_at)}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">{ar.common.createdAt}</dt>
            <dd className="font-semibold text-slate-900">{formatCairoDate(unit.created_at)}</dd>
          </div>
        </dl>

        <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-slate-700">{ar.units.statusLabel}</p>
            <SearchableSelect
              size="sm"
              value={unit.status}
              onChange={(value) => void handleStatusChange(value)}
              options={UNIT_STATUS_OPTIONS}
            />
            <p className="text-[11px] text-slate-500">{ar.units.statusChangeHint}</p>
          </div>
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-slate-700">{ar.units.linkedDealTitle}</p>
            {linkedDeal ? (
              <Link
                to={`/deals/${linkedDeal.id}`}
                className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50/60 p-2.5 text-xs font-medium text-blue-700 hover:bg-blue-50"
              >
                <DealsIcon className="h-4 w-4" />
                <span className="min-w-0 flex-1 truncate">{linkedDeal.title}</span>
                <span className="font-semibold">{formatMoneyEGP(linkedDeal.amount_minor)}</span>
              </Link>
            ) : (
              <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50/60 p-2.5 text-[11px] text-slate-500">
                {ar.units.noLinkedDeal}
              </p>
            )}
          </div>
        </div>

        {unit.notes ? (
          <p className="whitespace-pre-line border-t border-slate-100 pt-3 text-sm text-slate-700">
            {unit.notes}
          </p>
        ) : null}
      </div>

      <ConfirmDialog
        open={deleteOpen}
        title={ar.units.deleteConfirmTitle}
        message={ar.units.deleteConfirmMessage}
        isPending={deleteUnit.isPending}
        onConfirm={() => {
          setDeleteOpen(false);
          void handleDelete();
        }}
        onCancel={() => setDeleteOpen(false)}
      />
    </section>
  );
}
