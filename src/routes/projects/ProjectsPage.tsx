import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDate, formatMoneyEGP } from '../../lib/format';
import type { Project } from '../../features/projects/types';
import type { ProjectSort } from '../../features/projects/api';
import { useProjectUnitStatsQuery, useProjectsPageQuery } from '../../features/projects/queries';
import { Button } from '../../components/ui/Button';
import { PlusIcon } from '../../components/ui/Icons';
import { DataTable, type Column } from '../../components/ui/table/DataTable';
import { Pager } from '../../components/ui/table/Pager';
import { SearchField } from '../../components/ui/table/SearchField';
import { usePageClamp, useTableState } from '../../components/ui/table/useTableState';
import { EmptyState, ErrorState, NoPermissionState } from '../../components/ui/StateView';

export function ProjectsPage() {
  const navigate = useNavigate();
  const state = useTableState({ defaultSort: 'created_at', defaultDir: 'desc' });

  const params = {
    page: state.page,
    pageSize: state.pageSize,
    sort: state.sort as ProjectSort,
    dir: state.dir,
    search: state.search,
  };
  const projectsQuery = useProjectsPageQuery(params);
  const rows = projectsQuery.data?.rows ?? [];
  const total = projectsQuery.data?.total ?? 0;
  const page = usePageClamp(
    state.page,
    total,
    state.pageSize,
    state.setPage,
    projectsQuery.isSuccess
  );

  // Unit counts come from the database for the projects on this page, so a project with a
  // thousand units reads a thousand and not the length of a capped list.
  const ids = useMemo(() => rows.map((project) => project.id), [rows]);
  const statsQuery = useProjectUnitStatsQuery(ids);
  const statsById = useMemo(
    () => new Map((statsQuery.data ?? []).map((stat) => [stat.project_id, stat])),
    [statsQuery.data]
  );

  const columns: Array<Column<Project>> = [
    {
      key: 'name',
      header: ar.projects.colName,
      sortKey: 'name',
      cell: (project) => (
        <div className="min-w-0">
          <Link
            to={`/projects/${project.id}`}
            className="font-semibold text-slate-900 hover:text-blue-600"
          >
            {project.name}
          </Link>
          {project.developer ? (
            <p className="truncate text-[11px] text-slate-500">{project.developer}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'location',
      header: ar.projects.colLocation,
      sortKey: 'location',
      hideBelow: 'sm',
      cell: (project) => <span className="text-xs text-slate-600">{project.location ?? '—'}</span>,
    },
    {
      key: 'units',
      header: ar.projects.colUnits,
      align: 'end',
      cell: (project) => {
        const stat = statsById.get(project.id);
        return (
          <div className="text-end">
            <p className="text-sm font-semibold text-slate-900 tabular-nums">
              {stat ? stat.total_count : '—'}
            </p>
            {stat && stat.min_price_minor !== null && stat.max_price_minor !== null ? (
              <p className="text-[11px] text-slate-500 tabular-nums">
                {formatMoneyEGP(stat.min_price_minor)} - {formatMoneyEGP(stat.max_price_minor)}
              </p>
            ) : (
              <p className="text-[11px] text-slate-400">{ar.projects.noPriceRange}</p>
            )}
          </div>
        );
      },
    },
    {
      key: 'start',
      header: ar.projects.colStartDate,
      sortKey: 'start_date',
      hideBelow: 'md',
      cell: (project) => (
        <span className="whitespace-nowrap text-xs text-slate-600 tabular-nums">
          {formatCairoDate(project.start_date)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: ar.common.actions,
      align: 'end',
      cell: (project) => (
        <Link
          to={`/projects/${project.id}`}
          className="text-xs font-semibold text-blue-600 hover:underline"
        >
          {ar.projects.openButton}
        </Link>
      ),
    },
  ];

  if (projectsQuery.isError && isPermissionError(projectsQuery.error)) return <NoPermissionState />;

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

      <div className="crm-card rounded-xl p-3">
        <div className="max-w-sm">
          <SearchField
            value={state.searchInput}
            onChange={state.setSearchInput}
            placeholder={ar.projects.searchPlaceholder}
          />
        </div>
      </div>

      {projectsQuery.isError && !isPermissionError(projectsQuery.error) ? (
        <ErrorState
          message={mapErrorToArabic(projectsQuery.error)}
          onRetry={() => void projectsQuery.refetch()}
        />
      ) : projectsQuery.isSuccess && total === 0 && !state.isFiltered ? (
        <EmptyState
          message={ar.projects.empty}
          actionLabel={ar.projects.addButton}
          onAction={() => navigate('/projects/new')}
        />
      ) : (
        <DataTable
          columns={columns}
          rows={rows}
          total={total}
          isLoading={projectsQuery.isPending}
          isFetching={projectsQuery.isFetching}
          isFiltered={state.isFiltered}
          emptyMessage={ar.projects.empty}
          rowKey={(project) => project.id}
          sort={state.sort}
          dir={state.dir}
          onSort={(key) => state.setSort(key)}
          onRowClick={(project) => navigate(`/projects/${project.id}`)}
          footer={
            <Pager
              page={page}
              pageSize={state.pageSize}
              total={total}
              onPage={state.setPage}
              onPageSize={state.setPageSize}
              disabled={projectsQuery.isFetching}
            />
          }
        />
      )}
    </section>
  );
}
