import { useMutation, useQueryClient } from '@tanstack/react-query';
import { activitiesKeys } from '../activities/queries';
import { createReminder, deleteReminder, setReminderCompleted, snoozeReminder } from './api';
import { remindersKeys } from './queries';
import type { ReminderInput } from './types';

function useInvalidateReminders() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: remindersKeys.all });
    void queryClient.invalidateQueries({ queryKey: activitiesKeys.all });
  };
}

export function useCreateReminderMutation() {
  const invalidate = useInvalidateReminders();
  return useMutation({
    mutationFn: (input: ReminderInput) => createReminder(input),
    onSuccess: invalidate,
  });
}

export function useCompleteReminderMutation() {
  const invalidate = useInvalidateReminders();
  return useMutation({
    mutationFn: ({ id, completed }: { id: string; completed: boolean }) =>
      setReminderCompleted(id, completed),
    onSuccess: invalidate,
  });
}

export function useSnoozeReminderMutation() {
  const invalidate = useInvalidateReminders();
  return useMutation({
    mutationFn: ({ id, dueAt }: { id: string; dueAt: string }) => snoozeReminder(id, dueAt),
    onSuccess: invalidate,
  });
}

export function useDeleteReminderMutation() {
  const invalidate = useInvalidateReminders();
  return useMutation({
    mutationFn: (id: string) => deleteReminder(id),
    onSuccess: invalidate,
  });
}
