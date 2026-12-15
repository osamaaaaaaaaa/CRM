import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDate, formatMoneyEGP } from '../../lib/format';
import { useProjectsQuery } from '../../features/projects/queries';
import { useUnitsQuery } from '../../features/units/queries';
import { countUnitsByStatus } from '../../features/units/types';
import { useTenantImageUrlQuery } from '../../features/storage/api';
import { Button } from '../../components/ui/Button';
import { PlusIcon, ProjectsIcon, SearchIcon } from '../../components/ui/Icons';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  NoPermissionState,
} from '../../components/ui/StateView';

function ProjectCover({ path }: { path: string | null }) {
  const urlQuery = useTenantImageUrlQuery(path);
  const url = path ? (urlQuery.data ?? null) : null;

  if (url) {
    return <img src={url} alt="" className="h-32 w-full object-cover" />;
  }

  return (
    <div className="flex h-32 w-full items-center justify-center bg-linear-to-b from-blue-50 to-slate-50 text-blue-300">
      <ProjectsIcon className="h-9 w-9" />
    </div>
  );
}

export function ProjectsPage() {
  const navigate = useNavigate();
  const projectsQuery = useProjectsQuery();
  const unitsQuery = useUnitsQuery();
  const [search, setSearch] = useState('');

  const projects = useMemo(() => projectsQuery.data ?? [], [projectsQuery.data]);
  const units = useMemo(() => unitsQuery.data ?? [], [unitsQuery.data]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (project) =>
        project.name.toLowerCase().includes(q) ||
        (project.developer?.toLowerCase().includes(q) ?? false) ||
        (project.location?.toLowerCase().includes(q) ?? false)
    );
  }, [projects, search]);

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{ar.projects.title}</h2>
          <p className="text-xs text-slate-500">{ar.projects.subtitle}</p>
        </div>
        <Button onClick={() => navigate('/projects/new')}>
          <PlusIcon />
          {ar.projects.addButton}
        </Button>
      </div>

      {projects.length > 0 ? (
        <div className="crm-card rounded-xl p-3">
          <div className="relative max-w-sm">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={ar.projects.searchPlaceholder}
              className="h-8 w-full rounded-md border border-slate-200 bg-slate-50/70 ps-8 pe-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
            <SearchIcon className="pointer-events-none absolute start-2.5 top-2 h-4 w-4 text-slate-400" />
          </div>
        </div>
      ) : null}

      {projectsQuery.isLoading || unitsQuery.isLoading ? (
        <LoadingState />
      ) : projectsQuery.isError ? (
        isPermissionError(projectsQuery.error) ? (
          <NoPermissionState />
        ) : (
          <ErrorState
            message={mapErrorToArabic(projectsQuery.error)}
            onRetry={() => void projectsQuery.refetch()}
          />
        )
      ) : projects.length === 0 ? (
        <EmptyState
          message={ar.projects.empty}
          actionLabel={ar.projects.addButton}
          onAction={() => navigate('/projects/new')}
        />
      ) : filtered.length === 0 ? (
        <EmptyState message={ar.common.noResults} />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((project) => {
            const projectUnits = units.filter((unit) => unit.project_id === project.id);
            const counts = countUnitsByStatus(projectUnits);
            const priced = projectUnits.filter((unit) => unit.price_minor > 0);
            const minPrice = priced.length
              ? Math.min(...priced.map((unit) => unit.price_minor))
              : null;
            const maxPrice = priced.length
              ? Math.max(...priced.map((unit) => unit.price_minor))
              : null;

            return (
              <Link
                key={project.id}
                to={`/projects/${project.id}`}
                className="crm-card animate-card-rise group overflow-hidden rounded-xl transition-transform duration-200 hover:-translate-y-0.5"
              >
                <ProjectCover path={project.cover_path} />
                <div className="space-y-3 p-4">
                  <div>
                    <p className="text-sm font-bold text-slate-900 group-hover:text-blue-600">
                      {project.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {[project.developer, project.location].filter(Boolean).join(' · ') ||
                        ar.projects.developerLabel}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700">
                      {ar.units.kpiAvailable} {counts.available}
                    </span>
                    <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 font-medium text-amber-700">
                      {ar.units.kpiReserved} {counts.reserved}
                    </span>
                    <span className="rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 font-medium text-sky-700">
                      {ar.units.kpiContracted} {counts.contracted}
                    </span>
                    <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 font-medium text-slate-600">
                      {ar.units.kpiSold} {counts.sold}
                    </span>
                  </div>

                  <dl className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 text-xs">
                    <div>
                      <dt className="text-slate-500">{ar.projects.unitsCountLabel}</dt>
                      <dd className="font-semibold text-slate-900">{projectUnits.length}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">{ar.projects.priceRangeLabel}</dt>
                      <dd className="font-semibold text-slate-900">
                        {minPrice === null || maxPrice === null
                          ? ar.projects.noPriceRange
                          : `${formatMoneyEGP(minPrice)} - ${formatMoneyEGP(maxPrice)}`}
                      </dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-slate-500">{ar.projects.startDateLabel}</dt>
                      <dd className="font-semibold text-slate-900">
                        {formatCairoDate(project.start_date)}
                      </dd>
                    </div>
                  </dl>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
