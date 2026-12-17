import { useQuery } from '@tanstack/react-query';
import { useServerPage } from '../table/queries';
import {
  countUnitsForFilters,
  getUnitById,
  listUnitPhotos,
  listUnits,
  listUnitsPage,
  type UnitListParams,
} from './api';

export const unitsKeys = {
  all: ['units'] as const,
  detail: (id: string) => ['units', id] as const,
  photos: ['unit_photos'] as const,
};

export function useUnitsQuery(options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: unitsKeys.all,
    queryFn: listUnits,
    enabled: options.enabled ?? true,
  });
}

export function useUnitsPageQuery(params: UnitListParams) {
  return useServerPage(['units', 'page', params], () => listUnitsPage(params));
}

export function useUnitCountsQuery(
  params: Omit<UnitListParams, 'page' | 'pageSize' | 'sort' | 'dir' | 'status'>
) {
  return useQuery({
    queryKey: ['units', 'counts', params],
    queryFn: () => countUnitsForFilters(params),
  });
}

export function useUnitQuery(id: string | undefined) {
  return useQuery({
    queryKey: unitsKeys.detail(id ?? ''),
    queryFn: () => getUnitById(id ?? ''),
    enabled: Boolean(id),
  });
}

export function useUnitPhotosQuery() {
  return useQuery({
    queryKey: unitsKeys.photos,
    queryFn: listUnitPhotos,
  });
}
