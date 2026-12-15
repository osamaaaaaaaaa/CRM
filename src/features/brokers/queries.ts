import { useQuery } from '@tanstack/react-query';
import { listBrokers } from './api';

export const brokersKeys = {
  all: ['brokers'] as const,
};

export function useBrokersQuery() {
  return useQuery({ queryKey: brokersKeys.all, queryFn: listBrokers });
}
