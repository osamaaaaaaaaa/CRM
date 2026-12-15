import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createCompany, deleteCompany, updateCompany } from './api';
import { companiesKeys } from './queries';
import type { CompanyInsert, CompanyUpdate } from './types';

export function useCreateCompanyMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CompanyInsert) => createCompany(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: companiesKeys.all });
    },
  });
}

export function useUpdateCompanyMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: CompanyUpdate }) => updateCompany(id, patch),
    onSuccess: (_, variables) => {
      void queryClient.invalidateQueries({ queryKey: companiesKeys.all });
      void queryClient.invalidateQueries({ queryKey: companiesKeys.detail(variables.id) });
    },
  });
}

export function useDeleteCompanyMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteCompany(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: companiesKeys.all });
    },
  });
}
