import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createLead } from './api';
import { leadsKeys } from './queries';
import type { LeadInsert } from './types';

export function useCreateLeadMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: LeadInsert) => createLead(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: leadsKeys.all });
    },
  });
}
