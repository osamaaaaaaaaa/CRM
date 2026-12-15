import { useQuery } from '@tanstack/react-query';
import { getContactById, listContacts } from './api';

export const contactsKeys = {
  all: ['contacts'] as const,
  detail: (id: string) => ['contacts', id] as const,
};

export function useContactsQuery() {
  return useQuery({
    queryKey: contactsKeys.all,
    queryFn: listContacts,
  });
}

export function useContactQuery(id: string | undefined) {
  return useQuery({
    queryKey: contactsKeys.detail(id ?? ''),
    queryFn: () => getContactById(id ?? ''),
    enabled: Boolean(id),
  });
}
