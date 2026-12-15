import { useQuery } from '@tanstack/react-query';
import { fetchAiStatus } from './client';

export const aiKeys = {
  status: ['ai', 'status'] as const,
};

/**
 * Whether the edge function has a provider key. A failure here (function not
 * deployed yet, offline) is not an error the screen shows: it only means the
 * assist is not set up, and the buttons say so when pressed.
 */
export function useAiStatusQuery() {
  return useQuery({
    queryKey: aiKeys.status,
    queryFn: fetchAiStatus,
    staleTime: 5 * 60_000,
    retry: false,
  });
}
