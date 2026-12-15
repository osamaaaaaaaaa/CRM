import { useQuery } from '@tanstack/react-query';
import { listUnitHolds } from './api';
import { listUnitOptions } from './units';

export const reservationsKeys = {
  all: ['unit_holds'] as const,
  units: ['unit_options'] as const,
};

export function useUnitHoldsQuery() {
  return useQuery({ queryKey: reservationsKeys.all, queryFn: listUnitHolds });
}

export function useUnitOptionsQuery() {
  return useQuery({ queryKey: reservationsKeys.units, queryFn: listUnitOptions });
}
