import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  createPaymentLink,
  disconnectIntegration,
  pushToAccounting,
  saveIntegration,
  sendWhatsAppMessage,
  submitInvoiceToEta,
  testIntegration,
} from './client';
import { integrationsKeys } from './queries';
import type { ProviderId, RecordType } from './types';

function useInvalidateIntegrations() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: integrationsKeys.state });
    void queryClient.invalidateQueries({ queryKey: integrationsKeys.events });
  };
}

export function useSaveIntegrationMutation() {
  const invalidate = useInvalidateIntegrations();
  return useMutation({
    mutationFn: (input: {
      provider: ProviderId;
      config: Record<string, string>;
      secrets: Record<string, string>;
    }) => saveIntegration(input),
    onSuccess: invalidate,
  });
}

export function useTestIntegrationMutation() {
  const invalidate = useInvalidateIntegrations();
  return useMutation({
    mutationFn: (provider: ProviderId) => testIntegration(provider),
    onSuccess: invalidate,
  });
}

export function useDisconnectIntegrationMutation() {
  const invalidate = useInvalidateIntegrations();
  return useMutation({
    mutationFn: (provider: ProviderId) => disconnectIntegration(provider),
    onSuccess: invalidate,
  });
}

export function useSendWhatsAppMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      recordType: RecordType;
      recordId: string;
      phone: string;
      body: string;
    }) => sendWhatsAppMessage(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: integrationsKeys.whatsapp });
      void queryClient.invalidateQueries({ queryKey: integrationsKeys.events });
      void queryClient.invalidateQueries({ queryKey: ['activities'] });
    },
  });
}

export function useCreatePaymentLinkMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (invoiceId: string) => createPaymentLink(invoiceId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: integrationsKeys.payments });
      void queryClient.invalidateQueries({ queryKey: integrationsKeys.events });
      void queryClient.invalidateQueries({ queryKey: ['invoices'] });
    },
  });
}

export function useSubmitEtaMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (invoiceId: string) => submitInvoiceToEta(invoiceId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: integrationsKeys.eta });
      void queryClient.invalidateQueries({ queryKey: integrationsKeys.events });
      void queryClient.invalidateQueries({ queryKey: ['invoices'] });
    },
  });
}

export function usePushAccountingMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      provider: 'daftra' | 'qeed';
      kinds: Array<'customers' | 'invoices' | 'payments'>;
    }) => pushToAccounting(input.provider, input.kinds),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: integrationsKeys.events });
    },
  });
}
