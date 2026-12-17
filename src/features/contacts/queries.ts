import { useQuery } from '@tanstack/react-query';
import { useServerPage } from '../table/queries';
import { getContactById, listContacts, listContactsPage, type ContactListParams } from './api';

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

export function useContactsPageQuery(params: ContactListParams) {
  return useServerPage(['contacts', 'page', params], () => listContactsPage(params));
}

export function useContactQuery(id: string | undefined) {
  return useQuery({
    queryKey: contactsKeys.detail(id ?? ''),
    queryFn: () => getContactById(id ?? ''),
    enabled: Boolean(id),
  });
}
