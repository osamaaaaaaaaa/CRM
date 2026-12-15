import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createDeal, createStage, deleteDeal, deleteStage, updateDeal, updateStage } from './api';
import { dealsKeys } from './queries';
import type { DealInsert, DealUpdate, PipelineStageInsert, PipelineStageUpdate } from './types';

export function useCreateDealMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: DealInsert) => createDeal(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: dealsKeys.all });
    },
  });
}

export function useUpdateDealMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: DealUpdate }) => updateDeal(id, patch),
    onSuccess: (_, variables) => {
      void queryClient.invalidateQueries({ queryKey: dealsKeys.all });
      void queryClient.invalidateQueries({ queryKey: dealsKeys.detail(variables.id) });
    },
  });
}

export function useDeleteDealMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteDeal(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: dealsKeys.all });
    },
  });
}

export function useCreateStageMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: PipelineStageInsert) => createStage(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: dealsKeys.stages });
    },
  });
}

export function useUpdateStageMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: PipelineStageUpdate }) =>
      updateStage(id, patch),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: dealsKeys.stages });
    },
  });
}

export function useDeleteStageMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteStage(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: dealsKeys.stages });
    },
  });
}
