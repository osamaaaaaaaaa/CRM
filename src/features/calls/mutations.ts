import { useMutation, useQueryClient } from '@tanstack/react-query';
import { activitiesKeys } from '../activities/queries';
import { createActivity } from '../activities/api';
import { deleteCall, updateCall } from './api';
import { callsKeys } from './queries';
import type { CallRecording, CallUpdate } from './types';

function invalidateCalls(queryClient: ReturnType<typeof useQueryClient>, call?: CallRecording) {
  void queryClient.invalidateQueries({ queryKey: callsKeys.all });
  if (call?.lead_id)
    void queryClient.invalidateQueries({ queryKey: callsKeys.forTarget('lead', call.lead_id) });
  if (call?.deal_id)
    void queryClient.invalidateQueries({ queryKey: callsKeys.forTarget('deal', call.deal_id) });
}

export function useUpdateCallMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: CallUpdate }) => updateCall(id, patch),
    onSuccess: (call) => {
      invalidateCalls(queryClient, call);
      void queryClient.invalidateQueries({ queryKey: callsKeys.detail(call.id) });
    },
  });
}

export function useDeleteCallMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (call: CallRecording) => deleteCall(call),
    onSuccess: () => invalidateCalls(queryClient),
  });
}

/**
 * The agreed next step becomes a real task on the same lead or deal, dated from
 * the call. This is the only thing a call writes outside its own table.
 */
export function usePushNextStepTaskMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (call: CallRecording) =>
      createActivity({
        kind: 'task',
        subject: (call.next_step ?? '').slice(0, 160),
        description: call.summary ?? null,
        due_at: call.next_step_due ? `${call.next_step_due}T09:00:00` : null,
        priority: 'high',
        lead_id: call.lead_id,
        deal_id: call.deal_id,
        assigned_to: call.owner_id,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: activitiesKeys.all });
    },
  });
}
