import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createActivity, deleteActivity, updateActivity } from './api';
import { activitiesKeys } from './queries';
import type { ActivityInsert, ActivityUpdate } from './types';

export function useCreateActivityMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ActivityInsert) => createActivity(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: activitiesKeys.all });
    },
  });
}

export function useUpdateActivityMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: ActivityUpdate }) => updateActivity(id, patch),
    onSuccess: (_, variables) => {
      void queryClient.invalidateQueries({ queryKey: activitiesKeys.all });
      void queryClient.invalidateQueries({ queryKey: activitiesKeys.detail(variables.id) });
    },
  });
}

export function useDeleteActivityMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteActivity(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: activitiesKeys.all });
    },
  });
}
