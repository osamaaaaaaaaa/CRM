import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDate, formatMoneyEGP } from '../../lib/format';
import { formatUnitTypeLabel } from '../../lib/options';
import { useProjectQuery } from '../../features/projects/queries';
import { useDeleteProjectMutation } from '../../features/projects/mutations';
import { useUnitsQuery } from '../../features/units/queries';
import { countUnitsByStatus } from '../../features/units/types';
import { useTenantImageUrlQuery } from '../../features/storage/api';
import { UnitStatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/useToast';
import {
  ArrowBackIcon,
  EditIcon,
  PlusIcon,
  ProjectsIcon,
  TrashIcon,
} from '../../components/ui/Icons';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  NoPermissionState,
} from '../../components/ui/StateView';

export function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { notify } = useToast();

  const projectQuery = useProjectQuery(id);
  const unitsQuery = useUnitsQuery();
  const deleteProject = useDeleteProjectMutation();
  const [deleteOpen, setDeleteOpen] = useState(false);

  const project = projectQuery.data;
  const coverQuery = useTenantImageUrlQuery(project?.cover_path);
  const coverUrl = project?.cover_path ? (coverQuery.data ?? null) : null;

  if (projectQuery.isLoading || unitsQuery.isLoading) return <LoadingState />;
  if (projectQuery.isError) {
    if (isPermissionError(projectQuery.error)) return <NoPermissionState />;
    return (
      <ErrorState
        message={mapErrorToArabic(projectQuery.error)}
        onRetry={() => void projectQuery.refetch()}
      />
    );
  }
  if (!project) return <NoPermissionState />;

  const projectUnits = (unitsQuery.data ?? []).filter((unit) => unit.project_id === project.id);
  const counts = countUnitsByStatus(projectUnits);
  const priced = projectUnits.filter((unit) => unit.price_minor > 0);
  const minPrice = priced.length ? Math.min(...priced.map((unit) => unit.price_minor)) : null;
  const maxPrice = priced.length ? Math.max(...priced.map((unit) => unit.price_minor)) : null;

  async function handleDelete() {
    if (!project) return;
    await deleteProject.mutateAsync(project.id);
    notify(ar.common.toastDeleted);
    navigate('/projects', { replace: true });
  }

  return (
    <section className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/projects"
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 shadow-2xs hover:bg-slate-50 hover:text-slate-900"
        >
          <ArrowBackIcon />
          <span>{ar.projects.backToProjects}</span>
        </Link>
        <div className="flex items-center gap-2">
          <Button variant="secondary" onClick={() => navigate(`/projects/${project.id}/edit`)}>
            <EditIcon />
            {ar.common.edit}
          </Button>
          <Button variant="danger" onClick={() => setDeleteOpen(true)}>
            <TrashIcon />
            {ar.common.delete}
          </Button>
        </div>
      </div>

      <div className="crm-card animate-card-rise overflow-hidden rounded-xl">
        {coverUrl ? (
          <img src={coverUrl} alt="" className="h-44 w-full object-cover" />
        ) : (
          <div className="flex h-32 w-full items-center justify-center bg-linear-to-b from-blue-50 to-slate-50 text-blue-300">
            <ProjectsIcon className="h-10 w-10" />
          </div>
        )}
        <div className="space-y-4 p-5">
          <div>
            <h2 className="text-lg font-bold text-slate-900">{project.name}</h2>
            <p className="text-xs text-slate-500">
              {[project.developer, project.location].filter(Boolean).join(' · ') || '—'}
            </p>
          </div>

          <dl className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
              <dt className="text-slate-500">{ar.projects.unitsCountLabel}</dt>
              <dd className="mt-1 text-lg font-bold text-slate-900">{projectUnits.length}</dd>
            </div>
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3">
              <dt className="text-emerald-700">{ar.units.kpiAvailable}</dt>
              <dd className="mt-1 text-lg font-bold text-emerald-800">{counts.available}</dd>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-3">
              <dt className="text-amber-700">{ar.units.kpiReserved}</dt>
              <dd className="mt-1 text-lg font-bold text-amber-800">{counts.reserved}</dd>
            </div>
            <div className="rounded-lg border border-sky-200 bg-sky-50/60 p-3">
              <dt className="text-sky-700">{ar.units.kpiContracted}</dt>
              <dd className="mt-1 text-lg font-bold text-sky-800">{counts.contracted}</dd>
            </div>
          </dl>

          <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
            <div>
              <p className="text-slate-500">{ar.projects.priceRangeLabel}</p>
              <p className="font-semibold text-slate-900">
                {minPrice === null || maxPrice === null
                  ? ar.projects.noPriceRange
                  : `${formatMoneyEGP(minPrice)} - ${formatMoneyEGP(maxPrice)}`}
              </p>
            </div>
            <div>
              <p className="text-slate-500">{ar.projects.startDateLabel}</p>
              <p className="font-semibold text-slate-900">{formatCairoDate(project.start_date)}</p>
            </div>
          </div>

          {project.description ? (
            <p className="whitespace-pre-line border-t border-slate-100 pt-3 text-sm text-slate-700">
              {project.description}
            </p>
          ) : null}
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900">{ar.projects.unitsTabTitle}</h3>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => navigate(`/units/new?project=${project.id}`)}
          >
            <PlusIcon />
            {ar.projects.addUnitButton}
          </Button>
        </div>

        {projectUnits.length === 0 ? (
          <EmptyState
            message={ar.projects.noUnitsInProject}
            actionLabel={ar.projects.addUnitButton}
            onAction={() => navigate(`/units/new?project=${project.id}`)}
          />
        ) : (
          <div className="crm-card overflow-x-auto rounded-xl">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-3 text-start font-semibold">{ar.units.tableCode}</th>
                  <th className="px-4 py-3 text-start font-semibold">{ar.units.tableType}</th>
                  <th className="px-4 py-3 text-start font-semibold">{ar.units.tableArea}</th>
                  <th className="px-4 py-3 text-start font-semibold">{ar.units.tableSpecs}</th>
                  <th className="px-4 py-3 text-start font-semibold">{ar.units.tablePrice}</th>
                  <th className="px-4 py-3 text-start font-semibold">{ar.units.tableStatus}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {projectUnits.map((unit) => (
                  <tr key={unit.id} className="transition-colors hover:bg-blue-50/35">
                    <td className="px-4 py-3">
                      <Link
                        to={`/units/${unit.id}`}
                        className="font-semibold text-slate-900 hover:text-blue-600"
                      >
                        {unit.code}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {formatUnitTypeLabel(unit.unit_type)}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {unit.area_sqm === null ? '—' : `${unit.area_sqm} ${ar.units.areaSuffix}`}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {unit.bedrooms === null && unit.bathrooms === null
                        ? '—'
                        : `${unit.bedrooms ?? 0} ${ar.units.roomsSuffix} / ${unit.bathrooms ?? 0} ${ar.units.bathsSuffix}`}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {formatMoneyEGP(unit.price_minor)}
                    </td>
                    <td className="px-4 py-3">
                      <UnitStatusBadge status={unit.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={deleteOpen}
        title={ar.projects.deleteConfirmTitle}
        message={ar.projects.deleteConfirmMessage}
        confirmLabel={ar.common.delete}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={() => {
          setDeleteOpen(false);
          void handleDelete();
        }}
      />
    </section>
  );
}
