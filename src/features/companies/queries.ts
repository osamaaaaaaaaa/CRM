import { useQuery } from '@tanstack/react-query';
import { getCompanyById, listCompanies } from './api';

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

export function useCompanyQuery(id: string | undefined) {
  return useQuery({
    queryKey: companiesKeys.detail(id ?? ''),
    queryFn: () => getCompanyById(id ?? ''),
    enabled: Boolean(id),
  });
}
