import { useMutation, useQueryClient } from '@tanstack/react-query';
import { activitiesKeys } from '../activities/queries';
import { logPaymentReminder, type PaymentReminderLog } from './api';

export function useLogPaymentReminderMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: PaymentReminderLog) => logPaymentReminder(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: activitiesKeys.all });
    },
  });
}
