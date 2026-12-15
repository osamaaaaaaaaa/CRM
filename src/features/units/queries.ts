import { useQuery } from '@tanstack/react-query';
import { getUnitById, listUnitPhotos, listUnits } from './api';

export const unitsKeys = {
  all: ['units'] as const,
  detail: (id: string) => ['units', id] as const,
  photos: ['unit_photos'] as const,
};

export function useUnitsQuery() {
  return useQuery({
    queryKey: unitsKeys.all,
    queryFn: listUnits,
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
