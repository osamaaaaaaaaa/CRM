import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createActivity, deleteActivity, updateActivity } from './api';
import type { NoteInput } from './note';
import { activitiesKeys } from './queries';
import type { Activity, ActivityInsert, ActivityUpdate } from './types';

let pendingSeq = 0;

export function useCreateActivityMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ActivityInsert) => createActivity(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: activitiesKeys.all });
    },
  });
}

/**
 * A note typed straight into a record's timeline. The row is put at the top of the
 * cached list before the request leaves, so the log shows what the person wrote while
 * the insert is still in flight; the server's row replaces it on success and the cache
 * is refetched afterwards. On a refusal (a viewer, a lost session) the optimistic row is
 * taken back out and the caller puts the words back in the box.
 */
export function useAddNoteMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: NoteInput) => createActivity(input),
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: activitiesKeys.all });
      const previous = queryClient.getQueryData<Activity[]>(activitiesKeys.all);
      const now = new Date().toISOString();
      const pending: Activity = {
        id: `pending-${now}-${++pendingSeq}`,
        tenant_id: '',
        kind: input.kind ?? 'note',
        subject: input.subject,
        description: input.description ?? null,
        due_at: input.due_at ?? null,
        completed_at: input.completed_at ?? null,
        outcome: input.outcome ?? null,
        priority: input.priority ?? 'medium',
        lead_id: input.lead_id ?? null,
        deal_id: input.deal_id ?? null,
        contact_id: input.contact_id ?? null,
        company_id: input.company_id ?? null,
        assigned_to: input.assigned_to ?? null,
        created_by: input.created_by ?? '',
        created_at: now,
        updated_at: now,
      };
      queryClient.setQueryData<Activity[]>(activitiesKeys.all, (rows) => [
        pending,
        ...(rows ?? []),
      ]);
      return { previous };
    },
    onError: (_error, _input, context) => {
      if (context?.previous) {
        queryClient.setQueryData(activitiesKeys.all, context.previous);
      }
    },
    onSuccess: (row) => {
      queryClient.setQueryData<Activity[]>(activitiesKeys.all, (rows) => [
        row,
        ...(rows ?? []).filter(
          (existing) => existing.id !== row.id && !existing.id.startsWith('pending-')
        ),
      ]);
    },
    onSettled: () => {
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
