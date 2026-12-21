import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { t } from '../../i18n';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDate, formatCairoDateTime, formatMoneyEGP } from '../../lib/format';
import { formatUnitTypeLabel } from '../../lib/options';
import { useProjectQuery, useProjectUnitCountsQuery } from '../../features/projects/queries';
import { useCompaniesQuery } from '../../features/companies/queries';
import { ProjectLibrary } from '../../components/projects/ProjectLibrary';
import { ReportLinkSheet } from '../../components/projects/ReportLinkSheet';
import { canManageTenant } from '../../features/auth/permissions';
import { useDeleteProjectMutation } from '../../features/projects/mutations';
import { useUnitsPageQuery } from '../../features/units/queries';
import { useUnitVisitsQuery } from '../../features/visits/queries';
import { useTenantImageUrlQuery } from '../../features/storage/api';
import { UnitStatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/useToast';
import { PreviewCard } from '../../components/ui/table/PreviewCard';
import {
  ArrowBackIcon,
  EditIcon,
  PlusIcon,
  ProjectsIcon,
  TrashIcon,
} from '../../components/ui/Icons';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';

const UNIT_PREVIEW = 6;
const VISIT_PREVIEW = 5;

export function ProjectDetailPage({ tenantRole }: { tenantRole: string | null }) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { notify } = useToast();

  const projectQuery = useProjectQuery(id);
  const companiesQuery = useCompaniesQuery();
  const canManage = canManageTenant(tenantRole);
  const statsQuery = useProjectUnitCountsQuery(id);
  const deleteProject = useDeleteProjectMutation();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [reportLinkOpen, setReportLinkOpen] = useState(false);

  const project = projectQuery.data;
  const coverQuery = useTenantImageUrlQuery(project?.cover_path);
  const coverUrl = project?.cover_path ? (coverQuery.data ?? null) : null;

  // The project page never draws a whole related list: a preview, the real total, and a link
  // to the list itself filtered to this project.
  const unitsPreview = useUnitsPageQuery({
    page: 1,
    pageSize: UNIT_PREVIEW,
    sort: 'code',
    dir: 'asc',
    search: '',
    projectId: id ?? '',
  });
  const visitsPreview = useUnitVisitsQuery({
    tab: 'upcoming',
    page: 1,
    pageSize: VISIT_PREVIEW,
    sort: 'scheduled_at',
    dir: 'asc',
    search: '',
    projectId: id ?? '',
  });

  if (projectQuery.isLoading) return <LoadingState />;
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

  const stats = statsQuery.data;
  const unitRows = unitsPreview.data?.rows ?? [];
  const visitRows = visitsPreview.data?.rows ?? [];

  async function handleDelete() {
    if (!project) return;
    await deleteProject.mutateAsync(project.id);
    notify(t.common.toastDeleted);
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
          <span>{t.projects.backToProjects}</span>
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {canManage ? (
            <Button variant="secondary" onClick={() => setReportLinkOpen(true)}>
              {t.reportLink.button}
            </Button>
          ) : null}
          <Button variant="secondary" onClick={() => navigate(`/projects/${project.id}/edit`)}>
            <EditIcon />
            {t.common.edit}
          </Button>
          <Button variant="danger" onClick={() => setDeleteOpen(true)}>
            <TrashIcon />
            {t.common.delete}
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
              <dt className="text-slate-500">{t.projects.unitsCountLabel}</dt>
              <dd className="mt-1 text-lg font-bold text-slate-900 tabular-nums">
                {stats ? stats.total_count : '—'}
              </dd>
            </div>
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3">
              <dt className="text-emerald-700">{t.units.kpiAvailable}</dt>
              <dd className="mt-1 text-lg font-bold text-emerald-800 tabular-nums">
                {stats ? stats.available_count : '—'}
              </dd>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-3">
              <dt className="text-amber-700">{t.units.kpiReserved}</dt>
              <dd className="mt-1 text-lg font-bold text-amber-800 tabular-nums">
                {stats ? stats.reserved_count : '—'}
              </dd>
            </div>
            <div className="rounded-lg border border-sky-200 bg-sky-50/60 p-3">
              <dt className="text-sky-700">{t.units.kpiContracted}</dt>
              <dd className="mt-1 text-lg font-bold text-sky-800 tabular-nums">
                {stats ? stats.contracted_count : '—'}
              </dd>
            </div>
          </dl>

          <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
            <div>
              <p className="text-slate-500">{t.projects.priceRangeLabel}</p>
              <p className="font-semibold text-slate-900">
                {stats && stats.min_price_minor !== null && stats.max_price_minor !== null
                  ? `${formatMoneyEGP(stats.min_price_minor)} - ${formatMoneyEGP(stats.max_price_minor)}`
                  : t.projects.noPriceRange}
              </p>
            </div>
            <div>
              <p className="text-slate-500">{t.projects.startDateLabel}</p>
              <p className="font-semibold text-slate-900">{formatCairoDate(project.start_date)}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 text-xs sm:grid-cols-2">
            <div>
              <p className="text-slate-500">{t.projects.developerCompanyLabel}</p>
              <p className="font-semibold text-slate-900">
                {(companiesQuery.data ?? []).find(
                  (company) => company.id === project.developer_company_id
                )?.name ??
                  project.developer ??
                  '—'}
              </p>
            </div>
            <div>
              <p className="text-slate-500">{t.projects.commissionRateLabel}</p>
              <p className="font-semibold text-blue-700 tabular-nums">
                {project.commission_rate_bp / 100}
                {t.common.percentSuffix}
              </p>
              <p className="text-[11px] text-slate-400">{t.projects.libraryRateHint}</p>
            </div>
          </div>

          {project.description ? (
            <p className="whitespace-pre-line border-t border-slate-100 pt-3 text-sm text-slate-700">
              {project.description}
            </p>
          ) : null}

          {project.broker_notes ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-3">
              <p className="text-[11px] font-semibold text-amber-800">
                {t.projects.brokerNotesLabel}
              </p>
              <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-amber-900">
                {project.broker_notes}
              </p>
            </div>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => navigate(`/units/new?project=${project.id}`)}
        >
          <PlusIcon />
          {t.projects.addUnitButton}
        </Button>
      </div>

      <ProjectLibrary project={project} canManage={canManage} />

      <PreviewCard
        title={t.projects.unitsTabTitle}
        total={unitsPreview.data?.total ?? null}
        shown={unitRows.length}
        isLoading={unitsPreview.isPending}
        isError={unitsPreview.isError}
        onRetry={() => void unitsPreview.refetch()}
        seeAllHref={`/units?project=${project.id}`}
        emptyMessage={t.projects.noUnitsInProject}
      >
        <ul className="divide-y divide-slate-100">
          {unitRows.map((unit) => (
            <li
              key={unit.id}
              className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 transition-colors hover:bg-blue-50/30"
            >
              <div className="min-w-0">
                <Link
                  to={`/units/${unit.id}`}
                  className="text-xs font-semibold text-slate-900 hover:text-blue-600"
                >
                  {unit.code}
                </Link>
                <p className="text-[11px] text-slate-500">
                  {[
                    formatUnitTypeLabel(unit.unit_type),
                    unit.area_sqm === null ? null : `${unit.area_sqm} ${t.units.areaSuffix}`,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-900 tabular-nums">
                  {formatMoneyEGP(unit.price_minor)}
                </span>
                <UnitStatusBadge status={unit.status} />
              </div>
            </li>
          ))}
        </ul>
      </PreviewCard>

      <PreviewCard
        title={t.realEstate.visits.tabUpcoming}
        total={visitsPreview.data?.total ?? null}
        shown={visitRows.length}
        isLoading={visitsPreview.isPending}
        isError={visitsPreview.isError}
        onRetry={() => void visitsPreview.refetch()}
        seeAllHref={`/visits?project=${project.id}`}
        emptyMessage={t.realEstate.visits.emptyUpcoming}
      >
        <ul className="divide-y divide-slate-100">
          {visitRows.map((visit) => (
            <li
              key={visit.id}
              className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 transition-colors hover:bg-blue-50/30"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900">
                  {visit.title ?? t.realEstate.visits.titleLabel}
                </p>
                <p className="text-[11px] text-slate-500 tabular-nums">
                  {formatCairoDateTime(visit.scheduled_at)}
                  {visit.lead ? ` · ${visit.lead.name}` : ''}
                </p>
              </div>
              {visit.unit ? (
                <span className="text-[11px] text-slate-500 tabular-nums">{visit.unit.code}</span>
              ) : null}
            </li>
          ))}
        </ul>
      </PreviewCard>

      <ReportLinkSheet
        projectId={project.id}
        open={reportLinkOpen}
        onClose={() => setReportLinkOpen(false)}
      />

      <ConfirmDialog
        open={deleteOpen}
        title={t.projects.deleteConfirmTitle}
        message={t.projects.deleteConfirmMessage}
        confirmLabel={t.common.delete}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={() => {
          setDeleteOpen(false);
          void handleDelete();
        }}
      />
    </section>
  );
}
