import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createUnitVisit, deleteUnitVisit, updateUnitVisit } from './api';
import { visitsKeys } from './queries';
import type { UnitVisitInsert } from './types';

export function useCreateUnitVisitMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UnitVisitInsert) => createUnitVisit(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: visitsKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['activities'] });
    },
  });
}

export function useUpdateUnitVisitMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      patch,
    }: {
      id: string;
      patch: Partial<UnitVisitInsert> & { completed_at?: string | null };
    }) => updateUnitVisit(id, patch),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: visitsKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['activities'] });
    },
  });
}

export function useDeleteUnitVisitMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteUnitVisit(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: visitsKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['activities'] });
    },
  });
}
