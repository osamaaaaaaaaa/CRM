import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatMoneyEGP } from '../../lib/format';
import { formatUnitTypeLabel, UNIT_STATUS_OPTIONS, UNIT_TYPE_OPTIONS } from '../../lib/options';
import { useProjectsQuery } from '../../features/projects/queries';
import { useUnitsQuery } from '../../features/units/queries';
import {
  countUnitsByStatus,
  EMPTY_UNIT_FILTERS,
  filterUnits,
  type UnitFilters,
} from '../../features/units/types';
import { UnitStatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { PlusIcon, SearchIcon } from '../../components/ui/Icons';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  NoPermissionState,
} from '../../components/ui/StateView';

const numberInputClass =
  'h-8 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 shadow-2xs placeholder:text-slate-400 focus:border-blue-500 focus:outline-none';

export function UnitsPage() {
  const navigate = useNavigate();
  const unitsQuery = useUnitsQuery();
  const projectsQuery = useProjectsQuery();
  const [filters, setFilters] = useState<UnitFilters>(EMPTY_UNIT_FILTERS);

  const units = useMemo(() => unitsQuery.data ?? [], [unitsQuery.data]);
  const projects = useMemo(() => projectsQuery.data ?? [], [projectsQuery.data]);
  const projectNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const project of projects) map.set(project.id, project.name);
    return map;
  }, [projects]);

  const counts = countUnitsByStatus(units);
  const filtered = useMemo(() => filterUnits(units, filters), [units, filters]);
  const hasFilters = Object.values(filters).some((value) => value.trim() !== '');

  function update<K extends keyof UnitFilters>(key: K, value: UnitFilters[K]) {
    setFilters((prev) => ({ ...prev, [key]: value }));
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{ar.units.title}</h2>
          <p className="text-xs text-slate-500">{ar.units.subtitle}</p>
        </div>
        <Button
          onClick={() => navigate(projects.length === 0 ? '/projects/new' : '/units/new')}
          disabled={false}
        >
          <PlusIcon />
          {projects.length === 0 ? ar.projects.addButton : ar.units.addButton}
        </Button>
      </div>

      {units.length > 0 ? (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          <div className="crm-card rounded-xl p-3">
            <p className="text-[11px] text-slate-500">{ar.units.kpiTotal}</p>
            <p className="text-xl font-bold text-slate-900">{units.length}</p>
          </div>
          <div className="crm-card rounded-xl border-emerald-200/70 p-3">
            <p className="text-[11px] text-emerald-700">{ar.units.kpiAvailable}</p>
            <p className="text-xl font-bold text-emerald-800">{counts.available}</p>
          </div>
          <div className="crm-card rounded-xl border-amber-200/70 p-3">
            <p className="text-[11px] text-amber-700">{ar.units.kpiReserved}</p>
            <p className="text-xl font-bold text-amber-800">{counts.reserved}</p>
          </div>
          <div className="crm-card rounded-xl border-sky-200/70 p-3">
            <p className="text-[11px] text-sky-700">{ar.units.kpiContracted}</p>
            <p className="text-xl font-bold text-sky-800">{counts.contracted}</p>
          </div>
          <div className="crm-card rounded-xl p-3">
            <p className="text-[11px] text-slate-500">{ar.units.kpiSold}</p>
            <p className="text-xl font-bold text-slate-900">{counts.sold}</p>
          </div>
        </div>
      ) : null}

      <div className="crm-card space-y-2.5 rounded-xl p-3">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <input
              type="search"
              value={filters.search}
              onChange={(e) => update('search', e.target.value)}
              placeholder={ar.units.searchPlaceholder}
              className="h-8 w-full rounded-md border border-slate-200 bg-slate-50/70 ps-8 pe-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
            <SearchIcon className="pointer-events-none absolute start-2.5 top-2 h-4 w-4 text-slate-400" />
          </div>
          <SearchableSelect
            size="sm"
            value={filters.projectId}
            onChange={(value) => update('projectId', value)}
            options={[
              { value: '', label: ar.common.all },
              ...projects.map((project) => ({ value: project.id, label: project.name })),
            ]}
            placeholder={ar.units.filterProject}
          />
          <SearchableSelect
            size="sm"
            value={filters.type}
            onChange={(value) => update('type', value)}
            options={[{ value: '', label: ar.common.all }, ...UNIT_TYPE_OPTIONS]}
            placeholder={ar.units.filterType}
          />
          <SearchableSelect
            size="sm"
            value={filters.status}
            onChange={(value) => update('status', value)}
            options={[{ value: '', label: ar.common.all }, ...UNIT_STATUS_OPTIONS]}
            placeholder={ar.units.filterStatus}
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          <input
            type="number"
            min="0"
            value={filters.minArea}
            onChange={(e) => update('minArea', e.target.value)}
            placeholder={ar.units.filterAreaMin}
            aria-label={ar.units.filterAreaMin}
            className={numberInputClass}
            dir="ltr"
          />
          <input
            type="number"
            min="0"
            value={filters.maxArea}
            onChange={(e) => update('maxArea', e.target.value)}
            placeholder={ar.units.filterAreaMax}
            aria-label={ar.units.filterAreaMax}
            className={numberInputClass}
            dir="ltr"
          />
          <input
            type="number"
            min="0"
            value={filters.minPrice}
            onChange={(e) => update('minPrice', e.target.value)}
            placeholder={ar.units.filterPriceMin}
            aria-label={ar.units.filterPriceMin}
            className={numberInputClass}
            dir="ltr"
          />
          <input
            type="number"
            min="0"
            value={filters.maxPrice}
            onChange={(e) => update('maxPrice', e.target.value)}
            placeholder={ar.units.filterPriceMax}
            aria-label={ar.units.filterPriceMax}
            className={numberInputClass}
            dir="ltr"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] text-slate-500">
            {ar.units.resultsCount}: <span className="font-semibold">{filtered.length}</span>
          </p>
          {hasFilters ? (
            <Button variant="secondary" size="sm" onClick={() => setFilters(EMPTY_UNIT_FILTERS)}>
              {ar.units.clearFilters}
            </Button>
          ) : null}
        </div>
      </div>

      {unitsQuery.isLoading || projectsQuery.isLoading ? (
        <LoadingState />
      ) : unitsQuery.isError ? (
        isPermissionError(unitsQuery.error) ? (
          <NoPermissionState />
        ) : (
          <ErrorState
            message={mapErrorToArabic(unitsQuery.error)}
            onRetry={() => void unitsQuery.refetch()}
          />
        )
      ) : projects.length === 0 ? (
        <EmptyState
          message={ar.units.noProjectsYet}
          actionLabel={ar.projects.addButton}
          onAction={() => navigate('/projects/new')}
        />
      ) : units.length === 0 ? (
        <EmptyState
          message={ar.units.empty}
          actionLabel={ar.units.addButton}
          onAction={() => navigate('/units/new')}
        />
      ) : filtered.length === 0 ? (
        <EmptyState message={ar.common.noResults} />
      ) : (
        <div className="crm-card animate-card-rise overflow-x-auto rounded-xl">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3 text-start font-semibold">{ar.units.tableCode}</th>
                <th className="px-4 py-3 text-start font-semibold">{ar.units.tableProject}</th>
                <th className="px-4 py-3 text-start font-semibold">{ar.units.tableType}</th>
                <th className="px-4 py-3 text-start font-semibold">{ar.units.tableArea}</th>
                <th className="px-4 py-3 text-start font-semibold">{ar.units.tableSpecs}</th>
                <th className="px-4 py-3 text-start font-semibold">{ar.units.tablePrice}</th>
                <th className="px-4 py-3 text-start font-semibold">{ar.units.tableStatus}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((unit) => (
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
                    {projectNames.get(unit.project_id) ?? '—'}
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
    </section>
  );
}
