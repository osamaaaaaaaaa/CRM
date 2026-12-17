import { useMemo, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { SearchableSelect, type SelectOption } from '../../../components/ui/SearchableSelect';
import { useToast } from '../../../components/ui/useToast';
import { formatCairoDateTime, formatMoneyEGP } from '../../../lib/format';
import { useInvoicesQuery } from '../../invoices/queries';
import { useCreatePaymentLinkMutation } from '../mutations';
import { usePaymentRequestsQuery } from '../queries';
import { arIntegrations } from '../strings';
import type { PaymentRequest } from '../types';
import { NotConnectedNotice } from './NotConnectedNotice';

const STATUS_TONE: Record<string, string> = {
  created: 'border-sky-200 bg-sky-50 text-sky-700',
  paid: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  failed: 'border-rose-200 bg-rose-50 text-rose-700',
  expired: 'border-amber-200 bg-amber-50 text-amber-700',
  canceled: 'border-slate-200 bg-slate-100 text-slate-600',
};

export function PaymentsTab({
  connected,
  canManage,
  onOpenConnections,
}: {
  connected: boolean;
  canManage: boolean;
  onOpenConnections: () => void;
}) {
  const { notify } = useToast();
  const invoices = useInvoicesQuery();
  const requests = usePaymentRequestsQuery();
  const create = useCreatePaymentLinkMutation();

  const [invoiceId, setInvoiceId] = useState('');
  const [created, setCreated] = useState<PaymentRequest | null>(null);

  const unpaid = useMemo<SelectOption[]>(
    () =>
      (invoices.data ?? [])
        .filter((invoice) => invoice.status !== 'paid')
        .map((invoice) => ({
          value: invoice.id,
          label: invoice.number,
          sublabel: `${invoice.buyer_name} — ${formatMoneyEGP(invoice.total_minor)}`,
        })),
    [invoices.data]
  );

  async function onCreate() {
    if (!invoiceId) {
      notify(arIntegrations.messages.missingFields);
      return;
    }
    try {
      const result = await create.mutateAsync(invoiceId);
      if (result.ok && result.request) {
        setCreated(result.request);
        notify(arIntegrations.payments.created);
      } else {
        notify(result.error ?? arIntegrations.messages.providerError);
      }
    } catch {
      notify(arIntegrations.messages.providerError);
    }
  }

  return (
    <div className="space-y-4">
      {!connected ? (
        <NotConnectedNotice
          provider={arIntegrations.tabs.payments}
          onOpenConnections={onOpenConnections}
        />
      ) : null}

      <section className="crm-card rounded-xl p-4 sm:p-5">
        <h3 className="text-sm font-bold text-slate-900">{arIntegrations.payments.title}</h3>
        <p className="mt-1 text-xs text-slate-500">{arIntegrations.payments.subtitle}</p>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <SearchableSelect
            label={arIntegrations.payments.invoice}
            value={invoiceId}
            options={unpaid}
            disabled={!canManage}
            onChange={setInvoiceId}
          />
          <Button
            onClick={() => void onCreate()}
            disabled={!canManage || !connected || create.isPending}
          >
            {create.isPending ? arIntegrations.payments.creating : arIntegrations.payments.create}
          </Button>
        </div>

        {unpaid.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500">{arIntegrations.payments.unpaidEmpty}</p>
        ) : null}

        {created ? (
          <div className="mt-3 space-y-1 rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="text-xs font-medium text-slate-700">
              {arIntegrations.payments.linkTitle}
            </p>
            <p className="text-xs text-slate-600">
              {arIntegrations.payments.reference}: <span dir="ltr">{created.reference}</span>
            </p>
            {created.checkoutUrl ? (
              <a
                href={created.checkoutUrl}
                target="_blank"
                rel="noreferrer"
                dir="ltr"
                className="block truncate text-xs font-medium text-blue-600 underline"
              >
                {created.checkoutUrl}
              </a>
            ) : (
              <p className="text-xs text-slate-600">
                {arIntegrations.payments.reference}:{' '}
                <span dir="ltr">{created.providerReference ?? '—'}</span>
              </p>
            )}
          </div>
        ) : null}
      </section>

      <section className="crm-card rounded-xl p-4 sm:p-5">
        <h3 className="mb-3 text-sm font-bold text-slate-900">
          {arIntegrations.payments.logTitle}
        </h3>
        {requests.isLoading ? (
          <div className="h-3 w-40 animate-shimmer rounded" />
        ) : (requests.data ?? []).length === 0 ? (
          <p className="text-xs text-slate-500">{arIntegrations.payments.logEmpty}</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {(requests.data ?? []).map((request) => (
              <li key={request.id} className="flex flex-wrap items-center gap-2 py-2">
                <span
                  className={`rounded-md border px-2 py-0.5 text-xs ${STATUS_TONE[request.status] ?? 'border-slate-200 bg-slate-50 text-slate-600'}`}
                >
                  {arIntegrations.payments.statuses[request.status]}
                </span>
                <span className="text-xs font-medium text-slate-700">
                  {request.invoiceNumber ?? request.invoiceId.slice(0, 8)}
                </span>
                <span className="text-xs text-slate-600">
                  {formatMoneyEGP(request.amountMinor)}
                </span>
                <span dir="ltr" className="text-xs text-slate-400">
                  {request.reference}
                </span>
                <span className="text-xs text-slate-400">
                  {formatCairoDateTime(request.createdAt)}
                </span>
                {request.failureReason ? (
                  <span className="w-full break-words text-xs text-rose-600">
                    {request.failureReason}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
