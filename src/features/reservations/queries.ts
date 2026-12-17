import { useQuery } from '@tanstack/react-query';
import { useServerPage } from '../table/queries';
import {
  countUnitHoldsByScope,
  listUnitHolds,
  listUnitHoldsPage,
  type HoldListParams,
} from './api';
import { listUnitOptions } from './units';

export const reservationsKeys = {
  all: ['unit_holds'] as const,
  units: ['unit_options'] as const,
};

export function useUnitHoldsQuery() {
  return useQuery({ queryKey: reservationsKeys.all, queryFn: listUnitHolds });
}

export function useUnitHoldsPageQuery(params: HoldListParams) {
  return useServerPage(['unit_holds', 'page', params], () => listUnitHoldsPage(params));
}

export function useUnitHoldScopeCountsQuery() {
  return useQuery({ queryKey: ['unit_holds', 'scope_counts'], queryFn: countUnitHoldsByScope });
}

export function useUnitOptionsQuery() {
  return useQuery({ queryKey: reservationsKeys.units, queryFn: listUnitOptions });
}
