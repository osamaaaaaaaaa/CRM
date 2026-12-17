import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { Page } from '../../lib/paging';

/**
 * One server page for a list. `placeholderData` keeps the previous page on screen while the
 * next one is in flight, so changing page or sorting does not collapse the table to a
 * skeleton and lose the row the person was reading.
 */
export function useServerPage<T>(
  key: readonly unknown[],
  fetcher: () => Promise<Page<T>>,
  options: { enabled?: boolean } = {}
) {
  return useQuery({
    queryKey: key,
    queryFn: fetcher,
    enabled: options.enabled ?? true,
    placeholderData: keepPreviousData,
  });
}
