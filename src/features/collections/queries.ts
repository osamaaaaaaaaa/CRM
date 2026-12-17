import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useServerPage } from '../table/queries';
import {
  collectionsCustomers,
  collectionsTotals,
  listOwedInvoicesPage,
  type CustomerListParams,
  type OwedListParams,
} from './api';
import { useCompaniesQuery } from '../companies/queries';
import { useContactsQuery } from '../contacts/queries';
import { useInvoicesQuery } from '../invoices/queries';
import { todayInCairo } from '../invoices/status';
import { usePaidTotals } from '../payments/queries';
import { buildCollectionsView, reconcileCollections } from './aging';
import { resolveInvoiceContact } from './contact';

/**
 * One read of the invoices the app already loads, minus the payments recorded against them,
 * aggregated for the collections screen. The contacts and companies reads only supply the
 * numbers to chase on; when they are still loading the screen shows its money and offers the
 * copy path.
 */
export function useCollectionsQuery() {
  const invoicesQuery = useInvoicesQuery();
  const contactsQuery = useContactsQuery();
  const companiesQuery = useCompaniesQuery();
  const { totals } = usePaidTotals();

  const today = todayInCairo();
  const invoices = useMemo(() => invoicesQuery.data ?? [], [invoicesQuery.data]);

  const view = useMemo(
    () => buildCollectionsView(invoices, today, totals),
    [invoices, today, totals]
  );
  const reconciliation = useMemo(() => reconcileCollections(invoices, view), [invoices, view]);

  const contactsById = useMemo(
    () => new Map((contactsQuery.data ?? []).map((contact) => [contact.id, contact])),
    [contactsQuery.data]
  );
  const companiesById = useMemo(
    () => new Map((companiesQuery.data ?? []).map((company) => [company.id, company])),
    [companiesQuery.data]
  );

  /** invoice id -> the customer name and the number to chase on. */
  const contactsByInvoice = useMemo(() => {
    const contacts = [...contactsById.values()];
    const companies = [...companiesById.values()];
    const map = new Map<string, { name: string; phone: string | null }>();
    for (const row of view.rows) {
      map.set(row.invoice.id, resolveInvoiceContact(row.invoice, contacts, companies));
    }
    return map;
  }, [view, contactsById, companiesById]);

  return { invoicesQuery, view, reconciliation, contactsByInvoice };
}

export function useCollectionsTotalsQuery(today: string) {
  return useQuery({
    queryKey: ['collections', 'totals', today],
    queryFn: () => collectionsTotals(today),
  });
}

export function useCollectionsCustomersQuery(params: CustomerListParams) {
  return useServerPage(['collections', 'customers', params], () => collectionsCustomers(params));
}

export function useOwedInvoicesPageQuery(params: OwedListParams) {
  return useServerPage(['invoices', 'owed', params], () => listOwedInvoicesPage(params));
}
