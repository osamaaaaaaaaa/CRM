import { useQuery } from '@tanstack/react-query';
import {
  fetchEtaDocuments,
  fetchIntegrationEvents,
  fetchIntegrations,
  fetchPaymentRequests,
  fetchWhatsAppMessages,
} from './client';

export const integrationsKeys = {
  all: ['integrations'] as const,
  state: ['integrations', 'state'] as const,
  events: ['integrations', 'events'] as const,
  whatsapp: ['integrations', 'whatsapp'] as const,
  payments: ['integrations', 'payments'] as const,
  eta: ['integrations', 'eta'] as const,
};

/** The six provider states. Every member may read this; no key is in the payload. */
export function useIntegrationsQuery() {
  return useQuery({
    queryKey: integrationsKeys.state,
    queryFn: fetchIntegrations,
    staleTime: 30_000,
  });
}

/** The attempt log. The server answers only the owner and the admin, so a rep skips it. */
export function useIntegrationEventsQuery(enabled: boolean) {
  return useQuery({
    queryKey: integrationsKeys.events,
    queryFn: () => fetchIntegrationEvents(30),
    enabled,
    staleTime: 15_000,
  });
}

export function useWhatsAppMessagesQuery() {
  return useQuery({
    queryKey: integrationsKeys.whatsapp,
    queryFn: () => fetchWhatsAppMessages(30),
    staleTime: 15_000,
  });
}

export function usePaymentRequestsQuery() {
  return useQuery({
    queryKey: integrationsKeys.payments,
    queryFn: () => fetchPaymentRequests(30),
    staleTime: 15_000,
  });
}

export function useEtaDocumentsQuery() {
  return useQuery({
    queryKey: integrationsKeys.eta,
    queryFn: () => fetchEtaDocuments(30),
    staleTime: 15_000,
  });
}
