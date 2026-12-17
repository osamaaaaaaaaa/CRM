import { useQuery } from '@tanstack/react-query';
import { useServerPage } from '../table/queries';
import { listBrokers, listBrokersPage, type BrokerListParams } from './api';

export const brokersKeys = {
  all: ['brokers'] as const,
};

export function useBrokersPageQuery(params: BrokerListParams) {
  return useServerPage(['brokers', 'page', params], () => listBrokersPage(params));
}

export function useBrokersQuery() {
  return useQuery({ queryKey: brokersKeys.all, queryFn: listBrokers });
}
