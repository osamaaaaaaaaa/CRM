import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { deleteMatchCriteria, getMatchCriteria, listMatchCriteria, saveMatchCriteria } from './api';
import type { MatchCriteriaInput, MatchRecordKind } from './types';

export const matchingKeys = {
  all: ['match_criteria'] as const,
  record: (kind: MatchRecordKind, id: string) => ['match_criteria', kind, id] as const,
};

/** Every criteria row in the tenant, for the developer report's lead attribution. */
export function useAllMatchCriteriaQuery() {
  return useQuery({
    queryKey: [...matchingKeys.all, 'all'] as const,
    queryFn: listMatchCriteria,
  });
}

export function useMatchCriteriaQuery(kind: MatchRecordKind, recordId: string) {
  return useQuery({
    queryKey: matchingKeys.record(kind, recordId),
    queryFn: () => getMatchCriteria(kind, recordId),
  });
}

export function useSaveMatchCriteriaMutation(kind: MatchRecordKind, recordId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: MatchCriteriaInput) => saveMatchCriteria(kind, recordId, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: matchingKeys.all });
    },
  });
}

export function useDeleteMatchCriteriaMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteMatchCriteria(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: matchingKeys.all });
    },
  });
}
