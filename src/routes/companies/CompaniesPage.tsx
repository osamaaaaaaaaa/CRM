import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatMoneyEGP } from '../../lib/format';
import { formatCityLabel, formatIndustryLabel, INDUSTRY_OPTIONS } from '../../lib/options';
import { useCompaniesQuery } from '../../features/companies/queries';
import { useDealsQuery } from '../../features/deals/queries';
import { Button } from '../../components/ui/Button';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { CompaniesIcon, EditIcon, PlusIcon, SearchIcon } from '../../components/ui/Icons';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  NoPermissionState,
} from '../../components/ui/StateView';

export function CompaniesPage() {
  const navigate = useNavigate();
  const companiesQuery = useCompaniesQuery();
  const dealsQuery = useDealsQuery();

  const [search, setSearch] = useState('');
  const [industryFilter, setIndustryFilter] = useState('');

  const companies = useMemo(() => companiesQuery.data ?? [], [companiesQuery.data]);

  const dealsTotalByCompany = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of dealsQuery.data ?? []) {
      if (d.company_id) {
        map.set(d.company_id, (map.get(d.company_id) ?? 0) + d.amount_minor);
      }
    }
    return map;
  }, [dealsQuery.data]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return companies.filter((c) => {
      if (industryFilter && c.industry !== industryFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        (c.tax_number?.toLowerCase().includes(q) ?? false) ||
        (c.commercial_register?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [companies, search, industryFilter]);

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

      {companies.length > 0 ? (
        <div className="crm-card grid grid-cols-1 sm:grid-cols-2 gap-2.5 rounded-xl p-3">
          <div className="relative">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={ar.companies.searchPlaceholder}
              className="h-8 w-full rounded-md border border-slate-200 bg-slate-50/70 ps-8 pe-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
            <SearchIcon className="pointer-events-none absolute start-2.5 top-2 h-4 w-4 text-slate-400" />
          </div>
          <SearchableSelect
            size="sm"
            value={industryFilter}
            onChange={setIndustryFilter}
            options={[{ value: '', label: ar.common.all }, ...INDUSTRY_OPTIONS]}
            placeholder={ar.companies.filterIndustryPlaceholder}
          />
        </div>
      ) : null}

      {companiesQuery.isLoading ? (
        <LoadingState />
      ) : companiesQuery.isError ? (
        isPermissionError(companiesQuery.error) ? (
          <NoPermissionState />
        ) : (
          <ErrorState
            message={mapErrorToArabic(companiesQuery.error)}
            onRetry={() => void companiesQuery.refetch()}
          />
        )
      ) : companies.length === 0 ? (
        <EmptyState
          message={ar.companies.empty}
          actionLabel={ar.companies.addButton}
          onAction={() => navigate('/companies/new')}
        />
      ) : filtered.length === 0 ? (
        <EmptyState message={ar.common.noResults} />
      ) : (
        <div className="crm-card animate-card-rise overflow-x-auto rounded-xl">
          <table className="w-full text-sm text-start">
            <thead className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold text-start">{ar.companies.nameLabel}</th>
                <th className="px-4 py-3 font-semibold text-start">{ar.companies.industryLabel}</th>
                <th className="px-4 py-3 font-semibold text-start">{ar.companies.cityLabel}</th>
                <th className="px-4 py-3 font-semibold text-start">
                  {ar.companies.taxNumberLabel}
                </th>
                <th className="px-4 py-3 font-semibold text-start">
                  {ar.companies.totalDealsValueLabel}
                </th>
                <th className="px-4 py-3 font-semibold text-end">{ar.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((company) => {
                const dealsMinor = dealsTotalByCompany.get(company.id) ?? 0;
                return (
                  <tr key={company.id} className="transition-colors hover:bg-indigo-50/35">
                    <td className="px-4 py-3">
                      <Link
                        to={`/companies/${company.id}`}
                        className="flex items-center gap-2.5 group"
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-indigo-100 bg-indigo-50 text-indigo-600 transition-transform group-hover:scale-105">
                          <CompaniesIcon className="h-4 w-4" />
                        </span>
                        <div>
                          <p className="font-semibold text-slate-900 group-hover:text-indigo-600">
                            {company.name}
                          </p>
                          {company.phone ? (
                            <p className="text-xs text-slate-500" dir="ltr">
                              {company.phone}
                            </p>
                          ) : null}
                        </div>
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {formatIndustryLabel(company.industry)}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {formatCityLabel(company.city)}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 tabular-nums">
                      {company.tax_number ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-xs font-bold text-indigo-600 tabular-nums whitespace-nowrap">
                      {dealsMinor > 0 ? formatMoneyEGP(dealsMinor) : '—'}
                    </td>
                    <td className="px-4 py-3 text-end">
                      <Link
                        to={`/companies/${company.id}/edit`}
                        title={ar.common.edit}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:text-slate-900"
                      >
                        <EditIcon />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
