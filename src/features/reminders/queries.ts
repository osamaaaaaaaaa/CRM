import { useQuery } from '@tanstack/react-query';
import { listOpenReminders } from './api';

export const remindersKeys = {
  all: ['reminders'] as const,
};

/**
 * One poll a minute keeps the bell honest while the tab stays open. It is a
 * plain RLS-scoped read, and the same query feeds the reminders screen.
 */
export function useRemindersQuery(options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: remindersKeys.all,
    queryFn: listOpenReminders,
    enabled: options.enabled ?? true,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    staleTime: 30_000,
  });
}
