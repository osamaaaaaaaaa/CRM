import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatMoneyEGP } from '../../lib/format';
import { formatCityLabel, formatIndustryLabel, INDUSTRY_OPTIONS } from '../../lib/options';
import { useCompaniesPageQuery, useCompanyDealTotalsQuery } from '../../features/companies/queries';
import type { CompanySort } from '../../features/companies/api';
import type { Company } from '../../features/companies/types';
import { Button } from '../../components/ui/Button';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { CompaniesIcon, EditIcon, PlusIcon } from '../../components/ui/Icons';
import { DataTable, type Column } from '../../components/ui/table/DataTable';
import { Pager } from '../../components/ui/table/Pager';
import { SearchField } from '../../components/ui/table/SearchField';
import { usePageClamp, useTableState } from '../../components/ui/table/useTableState';
import { EmptyState, ErrorState, NoPermissionState } from '../../components/ui/StateView';

export function CompaniesPage() {
  const navigate = useNavigate();
  const state = useTableState({
    defaultSort: 'created_at',
    defaultDir: 'desc',
    filterKeys: ['industry'],
  });

  const params = {
    page: state.page,
    pageSize: state.pageSize,
    sort: state.sort as CompanySort,
    dir: state.dir,
    search: state.search,
    industry: state.filters.industry ?? '',
  };

  const companiesQuery = useCompaniesPageQuery(params);
  const rows = companiesQuery.data?.rows ?? [];
  const total = companiesQuery.data?.total ?? 0;
  const page = usePageClamp(
    state.page,
    total,
    state.pageSize,
    state.setPage,
    companiesQuery.isSuccess
  );

  const ids = useMemo(() => rows.map((company) => company.id), [rows]);
  const totalsQuery = useCompanyDealTotalsQuery(ids);
  const totalsById = useMemo(
    () => new Map((totalsQuery.data ?? []).map((row) => [row.company_id, row])),
    [totalsQuery.data]
  );

  const columns: Array<Column<Company>> = [
    {
      key: 'name',
      header: ar.companies.nameLabel,
      sortKey: 'name',
      cell: (company) => (
        <Link to={`/companies/${company.id}`} className="group flex items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-blue-100 bg-blue-50 text-blue-600">
            <CompaniesIcon className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate font-semibold text-slate-900 group-hover:text-blue-600">
              {company.name}
            </p>
            {company.phone ? (
              <p className="truncate text-[11px] text-slate-500 tabular-nums" dir="ltr">
                {company.phone}
              </p>
            ) : null}
          </div>
        </Link>
      ),
    },
    {
      key: 'industry',
      header: ar.companies.industryLabel,
      sortKey: 'industry',
      hideBelow: 'sm',
      cell: (company) => (
        <span className="text-xs text-slate-600">{formatIndustryLabel(company.industry)}</span>
      ),
    },
    {
      key: 'city',
      header: ar.companies.cityLabel,
      sortKey: 'city',
      hideBelow: 'md',
      cell: (company) => (
        <span className="text-xs text-slate-600">{formatCityLabel(company.city)}</span>
      ),
    },
    {
      key: 'tax',
      header: ar.companies.taxNumberLabel,
      hideBelow: 'lg',
      cell: (company) => (
        <span className="text-xs text-slate-500 tabular-nums" dir="ltr">
          {company.tax_number ?? '—'}
        </span>
      ),
    },
    {
      key: 'deals',
      header: ar.companies.totalDealsValueLabel,
      align: 'end',
      cell: (company) => {
        const totals = totalsById.get(company.id);
        if (!totalsQuery.data) {
          return <span className="text-xs text-slate-400">—</span>;
        }
        return (
          <div className="text-end">
            <p className="text-xs font-semibold text-slate-900 tabular-nums">
              {formatMoneyEGP(totals?.total_minor ?? 0)}
            </p>
            <p className="text-[11px] text-slate-500 tabular-nums">{totals?.deals_count ?? 0}</p>
          </div>
        );
      },
    },
    {
      key: 'actions',
      header: ar.common.actions,
      align: 'end',
      cell: (company) => (
        <Link
          to={`/companies/${company.id}/edit`}
          title={ar.common.edit}
          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:text-slate-900"
        >
          <EditIcon />
        </Link>
      ),
    },
  ];

  if (companiesQuery.isError && isPermissionError(companiesQuery.error))
    return <NoPermissionState />;

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{ar.companies.title}</h2>
          <p className="text-xs text-slate-500">{ar.companies.subtitle}</p>
        </div>
        <Button onClick={() => navigate('/companies/new')}>
          <PlusIcon />
          {ar.companies.addButton}
        </Button>
      </div>

      <div className="crm-card grid grid-cols-1 gap-2.5 rounded-xl p-3 sm:grid-cols-2">
        <SearchField
          value={state.searchInput}
          onChange={state.setSearchInput}
          placeholder={ar.companies.searchPlaceholder}
        />
        <SearchableSelect
          size="sm"
          value={state.filters.industry ?? ''}
          onChange={(value) => state.setFilter('industry', value)}
          options={[{ value: '', label: ar.common.all }, ...INDUSTRY_OPTIONS]}
          placeholder={ar.companies.filterIndustryPlaceholder}
        />
      </div>

      {companiesQuery.isError && !isPermissionError(companiesQuery.error) ? (
        <ErrorState
          message={mapErrorToArabic(companiesQuery.error)}
          onRetry={() => void companiesQuery.refetch()}
        />
      ) : companiesQuery.isSuccess && total === 0 && !state.isFiltered ? (
        <EmptyState
          message={ar.companies.empty}
          actionLabel={ar.companies.addButton}
          onAction={() => navigate('/companies/new')}
        />
      ) : (
        <DataTable
          columns={columns}
          rows={rows}
          total={total}
          isLoading={companiesQuery.isPending}
          isFetching={companiesQuery.isFetching}
          isFiltered={state.isFiltered}
          emptyMessage={ar.companies.empty}
          rowKey={(company) => company.id}
          sort={state.sort}
          dir={state.dir}
          onSort={(key) => state.setSort(key)}
          footer={
            <Pager
              page={page}
              pageSize={state.pageSize}
              total={total}
              onPage={state.setPage}
              onPageSize={state.setPageSize}
              disabled={companiesQuery.isFetching}
            />
          }
        />
      )}
    </section>
  );
}
