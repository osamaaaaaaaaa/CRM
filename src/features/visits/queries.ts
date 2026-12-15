import { useQuery } from '@tanstack/react-query';
import { listUnitVisits } from './api';

export const visitsKeys = {
  all: ['unit_visits'] as const,
};

export function useUnitVisitsQuery() {
  return useQuery({ queryKey: visitsKeys.all, queryFn: listUnitVisits });
}
