import { useQuery } from '@tanstack/react-query';
import { useServerPage } from '../table/queries';
import {
  companyDealTotals,
  getCompanyById,
  listCompanies,
  listCompaniesPage,
  type CompanyListParams,
} from './api';

export const companiesKeys = {
  all: ['companies'] as const,
  detail: (id: string) => ['companies', id] as const,
};

export function useCompaniesQuery() {
  return useQuery({
    queryKey: companiesKeys.all,
    queryFn: listCompanies,
  });
}

export function useCompaniesPageQuery(params: CompanyListParams) {
  return useServerPage(['companies', 'page', params], () => listCompaniesPage(params));
}

export function useCompanyDealTotalsQuery(companyIds: string[]) {
  return useQuery({
    queryKey: ['companies', 'deal_totals', companyIds],
    queryFn: () => companyDealTotals(companyIds),
    enabled: companyIds.length > 0,
  });
}

export function useCompanyQuery(id: string | undefined) {
  return useQuery({
    queryKey: companiesKeys.detail(id ?? ''),
    queryFn: () => getCompanyById(id ?? ''),
    enabled: Boolean(id),
  });
}
