import { useMutation, useQueryClient } from '@tanstack/react-query';
import { convertLeadToContact, createLead, deleteLead, updateLead } from './api';
import { leadsKeys } from './queries';
import type { ConvertLeadParams, LeadInsert, LeadUpdate } from './types';

export function useCreateLeadMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: LeadInsert) => createLead(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: leadsKeys.all });
    },
  });
}

export function useUpdateLeadMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: LeadUpdate }) => updateLead(id, patch),
    onSuccess: (_, variables) => {
      void queryClient.invalidateQueries({ queryKey: leadsKeys.all });
      void queryClient.invalidateQueries({ queryKey: leadsKeys.detail(variables.id) });
    },
  });
}

export function useDeleteLeadMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => deleteLead(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: leadsKeys.all });
    },
  });
}

export function useConvertLeadMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (params: ConvertLeadParams) => convertLeadToContact(params),
    onSuccess: (_, variables) => {
      void queryClient.invalidateQueries({ queryKey: leadsKeys.all });
      void queryClient.invalidateQueries({ queryKey: leadsKeys.detail(variables.leadId) });
      void queryClient.invalidateQueries({ queryKey: ['contacts'] });
      void queryClient.invalidateQueries({ queryKey: ['companies'] });
      void queryClient.invalidateQueries({ queryKey: ['deals'] });
      void queryClient.invalidateQueries({ queryKey: ['activities'] });
    },
  });
}
