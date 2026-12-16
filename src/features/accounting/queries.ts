import { useQuery } from '@tanstack/react-query';
import { loadExportData } from './api';
import type { ExportRange } from './types';

export const accountingKeys = {
  export: (fromKey: string, toKey: string) => ['accounting', 'export', fromKey, toKey] as const,
};

export function useExportDataQuery(range: ExportRange, enabled: boolean) {
  return useQuery({
    queryKey: accountingKeys.export(range.fromKey, range.toKey),
    queryFn: () => loadExportData(range),
    enabled,
  });
}
