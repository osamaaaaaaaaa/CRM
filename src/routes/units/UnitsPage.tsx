import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatMoneyEGP, parseEgpToMinor } from '../../lib/format';
import { formatUnitTypeLabel, UNIT_STATUS_OPTIONS, UNIT_TYPE_OPTIONS } from '../../lib/options';
import { useProjectsQuery } from '../../features/projects/queries';
import { useUnitCountsQuery, useUnitsPageQuery } from '../../features/units/queries';
import type { UnitSort } from '../../features/units/api';
import type { Unit } from '../../features/units/types';
import { UnitStatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { PlusIcon } from '../../components/ui/Icons';
import { DataTable, type Column } from '../../components/ui/table/DataTable';
import { Pager } from '../../components/ui/table/Pager';
import { SearchField } from '../../components/ui/table/SearchField';
import { usePageClamp, useTableState } from '../../components/ui/table/useTableState';
import { EmptyState, ErrorState, NoPermissionState } from '../../components/ui/StateView';

const numberInputClass =
  'h-8 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 shadow-2xs placeholder:text-slate-400 focus:border-blue-500 focus:outline-none';

function toNumber(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

export function UnitsPage() {
  const navigate = useNavigate();
  const projectsQuery = useProjectsQuery();
  const state = useTableState({
    defaultSort: 'code',
    defaultDir: 'asc',
    filterKeys: ['project', 'status', 'type', 'minArea', 'maxArea', 'minPrice', 'maxPrice'],
  });

  const filters = {
    projectId: state.filters.project ?? '',
    status: state.filters.status ?? '',
    unitType: state.filters.type ?? '',
    minArea: toNumber(state.filters.minArea ?? ''),
    maxArea: toNumber(state.filters.maxArea ?? ''),
    minPriceMinor: parseEgpToMinor(state.filters.minPrice ?? ''),
    maxPriceMinor: parseEgpToMinor(state.filters.maxPrice ?? ''),
  };

  const params = {
    page: state.page,
    pageSize: state.pageSize,
    sort: state.sort as UnitSort,
    dir: state.dir,
    search: state.search,
    ...filters,
  };

  const unitsQuery = useUnitsPageQuery(params);
  const countsQuery = useUnitCountsQuery({
    search: state.search,
    projectId: filters.projectId,
    unitType: filters.unitType,
    minArea: filters.minArea,
    maxArea: filters.maxArea,
    minPriceMinor: filters.minPriceMinor,
    maxPriceMinor: filters.maxPriceMinor,
  });

  const projects = useMemo(() => projectsQuery.data ?? [], [projectsQuery.data]);
  const projectNames = useMemo(
    () => new Map(projects.map((project) => [project.id, project.name])),
    [projects]
  );

  const rows = unitsQuery.data?.rows ?? [];
  const total = unitsQuery.data?.total ?? 0;
  const page = usePageClamp(state.page, total, state.pageSize, state.setPage, unitsQuery.isSuccess);
  const counts = countsQuery.data;

  const columns: Array<Column<Unit>> = [
    {
      key: 'code',
      header: ar.units.tableCode,
      sortKey: 'code',
      cell: (unit) => (
        <Link
          to={`/units/${unit.id}`}
          className="font-semibold text-slate-900 hover:text-blue-600 tabular-nums"
        >
          {unit.code}
        </Link>
      ),
    },
    {
      key: 'project',
      header: ar.units.tableProject,
      hideBelow: 'md',
      cell: (unit) => (
        <span className="text-xs text-slate-600">{projectNames.get(unit.project_id) ?? '—'}</span>
      ),
    },
    {
      key: 'type',
      header: ar.units.tableType,
      hideBelow: 'lg',
      cell: (unit) => (
        <span className="text-xs text-slate-600">{formatUnitTypeLabel(unit.unit_type)}</span>
      ),
    },
    {
      key: 'area',
      header: ar.units.tableArea,
      sortKey: 'area_sqm',
      hideBelow: 'sm',
      cell: (unit) => (
        <span className="whitespace-nowrap text-xs text-slate-600 tabular-nums">
          {unit.area_sqm === null ? '—' : `${unit.area_sqm} ${ar.units.areaSuffix}`}
        </span>
      ),
    },
    {
      key: 'specs',
      header: ar.units.tableSpecs,
      hideBelow: 'lg',
      cell: (unit) =>
        unit.bedrooms === null && unit.bathrooms === null ? (
          <span className="text-xs text-slate-400">—</span>
        ) : (
          <span className="whitespace-nowrap text-xs text-slate-600 tabular-nums">
            {unit.bedrooms ?? 0} {ar.units.roomsSuffix} / {unit.bathrooms ?? 0}{' '}
            {ar.units.bathsSuffix}
          </span>
        ),
    },
    {
      key: 'price',
      header: ar.units.tablePrice,
      sortKey: 'price_minor',
      cell: (unit) => (
        <span className="whitespace-nowrap text-xs font-semibold text-slate-900 tabular-nums">
          {formatMoneyEGP(unit.price_minor)}
        </span>
      ),
    },
    {
      key: 'status',
      header: ar.units.tableStatus,
      sortKey: 'status',
      cell: (unit) => <UnitStatusBadge status={unit.status} />,
    },
  ];

  if (unitsQuery.isError && isPermissionError(unitsQuery.error)) return <NoPermissionState />;

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{ar.units.title}</h2>
          <p className="text-xs text-slate-500">{ar.units.subtitle}</p>
        </div>
        <Button onClick={() => navigate(projects.length === 0 ? '/projects/new' : '/units/new')}>
          <PlusIcon />
          {projects.length === 0 ? ar.projects.addButton : ar.units.addButton}
        </Button>
      </div>

      {/* The tiles count the whole filtered result in the database, not the loaded page. */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
        <div className="crm-card rounded-xl p-3">
          <p className="text-[11px] text-slate-500">{ar.units.kpiTotal}</p>
          <p className="text-xl font-bold text-slate-900 tabular-nums">{counts?.total ?? '—'}</p>
        </div>
        <div className="crm-card rounded-xl border-emerald-200/70 p-3">
          <p className="text-[11px] text-emerald-700">{ar.units.kpiAvailable}</p>
          <p className="text-xl font-bold text-emerald-800 tabular-nums">
            {counts?.available ?? '—'}
          </p>
        </div>
        <div className="crm-card rounded-xl border-amber-200/70 p-3">
          <p className="text-[11px] text-amber-700">{ar.units.kpiReserved}</p>
          <p className="text-xl font-bold text-amber-800 tabular-nums">{counts?.reserved ?? '—'}</p>
        </div>
        <div className="crm-card rounded-xl border-sky-200/70 p-3">
          <p className="text-[11px] text-sky-700">{ar.units.kpiContracted}</p>
          <p className="text-xl font-bold text-sky-800 tabular-nums">{counts?.contracted ?? '—'}</p>
        </div>
        <div className="crm-card rounded-xl p-3">
          <p className="text-[11px] text-slate-500">{ar.units.kpiSold}</p>
          <p className="text-xl font-bold text-slate-900 tabular-nums">{counts?.sold ?? '—'}</p>
        </div>
      </div>

      <div className="crm-card space-y-2.5 rounded-xl p-3">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <SearchField
            value={state.searchInput}
            onChange={state.setSearchInput}
            placeholder={ar.units.searchPlaceholder}
          />
          <SearchableSelect
            size="sm"
            value={filters.projectId}
            onChange={(value) => state.setFilter('project', value)}
            options={[
              { value: '', label: ar.common.all },
              ...projects.map((project) => ({ value: project.id, label: project.name })),
            ]}
            placeholder={ar.units.filterProject}
          />
          <SearchableSelect
            size="sm"
            value={filters.unitType}
            onChange={(value) => state.setFilter('type', value)}
            options={[{ value: '', label: ar.common.all }, ...UNIT_TYPE_OPTIONS]}
            placeholder={ar.units.filterType}
          />
          <SearchableSelect
            size="sm"
            value={filters.status}
            onChange={(value) => state.setFilter('status', value)}
            options={[{ value: '', label: ar.common.all }, ...UNIT_STATUS_OPTIONS]}
            placeholder={ar.units.filterStatus}
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          <input
            type="number"
            min="0"
            value={state.filters.minArea ?? ''}
            onChange={(e) => state.setFilter('minArea', e.target.value)}
            placeholder={ar.units.filterAreaMin}
            aria-label={ar.units.filterAreaMin}
            className={numberInputClass}
            dir="ltr"
          />
          <input
            type="number"
            min="0"
            value={state.filters.maxArea ?? ''}
            onChange={(e) => state.setFilter('maxArea', e.target.value)}
            placeholder={ar.units.filterAreaMax}
            aria-label={ar.units.filterAreaMax}
            className={numberInputClass}
            dir="ltr"
          />
          <input
            type="number"
            min="0"
            value={state.filters.minPrice ?? ''}
            onChange={(e) => state.setFilter('minPrice', e.target.value)}
            placeholder={ar.units.filterPriceMin}
            aria-label={ar.units.filterPriceMin}
            className={numberInputClass}
            dir="ltr"
          />
          <input
            type="number"
            min="0"
            value={state.filters.maxPrice ?? ''}
            onChange={(e) => state.setFilter('maxPrice', e.target.value)}
            placeholder={ar.units.filterPriceMax}
            aria-label={ar.units.filterPriceMax}
            className={numberInputClass}
            dir="ltr"
          />
        </div>

        {state.isFiltered ? (
          <div className="flex justify-end">
            <Button variant="secondary" size="sm" onClick={state.clearFilters}>
              {ar.units.clearFilters}
            </Button>
          </div>
        ) : null}
      </div>

      {unitsQuery.isError && !isPermissionError(unitsQuery.error) ? (
        <ErrorState
          message={mapErrorToArabic(unitsQuery.error)}
          onRetry={() => void unitsQuery.refetch()}
        />
      ) : projectsQuery.isSuccess && projects.length === 0 ? (
        <EmptyState
          message={ar.units.noProjectsYet}
          actionLabel={ar.projects.addButton}
          onAction={() => navigate('/projects/new')}
        />
      ) : (
        <DataTable
          columns={columns}
          rows={rows}
          total={total}
          isLoading={unitsQuery.isPending}
          isFetching={unitsQuery.isFetching}
          isFiltered={state.isFiltered}
          emptyMessage={ar.units.empty}
          rowKey={(unit) => unit.id}
          sort={state.sort}
          dir={state.dir}
          onSort={(key) => state.setSort(key)}
          onRowClick={(unit) => navigate(`/units/${unit.id}`)}
          footer={
            <Pager
              page={page}
              pageSize={state.pageSize}
              total={total}
              onPage={state.setPage}
              onPageSize={state.setPageSize}
              disabled={unitsQuery.isFetching}
            />
          }
        />
      )}
    </section>
  );
}
