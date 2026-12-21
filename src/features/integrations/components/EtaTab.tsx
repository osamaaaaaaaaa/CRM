import { useMemo, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { SearchableSelect, type SelectOption } from '../../../components/ui/SearchableSelect';
import { useToast } from '../../../components/ui/useToast';
import { formatCairoDateTime, formatMoneyEGP } from '../../../lib/format';
import { useInvoicesQuery } from '../../invoices/queries';
import { useSubmitEtaMutation } from '../mutations';
import { useEtaDocumentsQuery } from '../queries';
import { arIntegrations } from '../strings';
import type { EtaDocument } from '../types';
import { NotConnectedNotice } from './NotConnectedNotice';
import { t } from '../../../i18n';

const STATUS_TONE: Record<string, string> = {
  submitted: 'border-sky-200 bg-sky-50 text-sky-700',
  accepted: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  rejected: 'border-rose-200 bg-rose-50 text-rose-700',
  failed: 'border-rose-200 bg-rose-50 text-rose-700',
};

function missingLabel(key: string): string {
  const map: Record<string, string> = arIntegrations.eta.missingFields;
  return map[key] ?? key;
}

export function EtaTab({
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
  const documents = useEtaDocumentsQuery();
  const submit = useSubmitEtaMutation();

  const [invoiceId, setInvoiceId] = useState('');
  const [missing, setMissing] = useState<string[]>([]);
  const [result, setResult] = useState<EtaDocument | null>(null);

  const options = useMemo<SelectOption[]>(
    () =>
      (invoices.data ?? []).map((invoice) => ({
        value: invoice.id,
        label: invoice.number,
        sublabel: `${invoice.buyer_name} — ${formatMoneyEGP(invoice.total_minor)}`,
      })),
    [invoices.data]
  );

  async function onSubmit() {
    if (!invoiceId) {
      notify(arIntegrations.messages.missingFields);
      return;
    }
    setMissing([]);
    setResult(null);
    try {
      const response = await submit.mutateAsync(invoiceId);
      setMissing(response.missing);
      setResult(response.document);
      if (response.ok) {
        notify(arIntegrations.eta.submitted);
      } else {
        notify(response.error ?? arIntegrations.messages.providerError);
      }
    } catch {
      notify(arIntegrations.messages.providerError);
    }
  }

  return (
    <div className="space-y-4">
      {!connected ? (
        <NotConnectedNotice
          provider={arIntegrations.tabs.eta}
          onOpenConnections={onOpenConnections}
        />
      ) : null}

      <section className="crm-card rounded-xl p-4 sm:p-5">
        <h3 className="text-sm font-bold text-slate-900">{arIntegrations.eta.title}</h3>
        <p className="mt-1 text-xs text-slate-500">{arIntegrations.eta.subtitle}</p>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <SearchableSelect
            label={arIntegrations.eta.invoice}
            value={invoiceId}
            options={options}
            disabled={!canManage}
            onChange={setInvoiceId}
          />
          <Button
            onClick={() => void onSubmit()}
            disabled={!canManage || !connected || submit.isPending}
          >
            {submit.isPending ? arIntegrations.eta.submitting : arIntegrations.eta.submit}
          </Button>
        </div>

        <p className="mt-3 rounded-md border border-amber-200 bg-amber-50 p-2 text-xs leading-relaxed text-amber-800">
          {arIntegrations.eta.signingNote}
        </p>

        {missing.length > 0 ? (
          <p className="mt-2 text-xs text-rose-600">
            {arIntegrations.eta.missing}: {missing.map(missingLabel).join(t.common.listSeparator)}
          </p>
        ) : null}

        {result ? (
          <div className="mt-3 space-y-1 rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="text-xs font-medium text-slate-700">{arIntegrations.eta.statusTitle}</p>
            <p className="text-xs text-slate-600">
              {arIntegrations.eta.statuses[result.status] ?? result.status}
            </p>
            {result.etaUuid ? (
              <p className="break-all text-xs text-slate-600">
                {arIntegrations.eta.uuid}: <span dir="ltr">{result.etaUuid}</span>
              </p>
            ) : null}
            {result.etaLongId ? (
              <p className="break-all text-xs text-slate-600">
                {arIntegrations.eta.longId}: <span dir="ltr">{result.etaLongId}</span>
              </p>
            ) : null}
            {result.qr ? (
              <p className="break-all text-xs text-slate-600">
                {arIntegrations.eta.qr}: <span dir="ltr">{result.qr}</span>
              </p>
            ) : (
              <p className="text-xs text-slate-400">{arIntegrations.eta.noQr}</p>
            )}
            {result.errors.length > 0 ? (
              <ul className="space-y-0.5">
                {result.errors.map((error) => (
                  <li key={error} className="break-words text-xs text-rose-600">
                    {error}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </section>

      <section className="crm-card rounded-xl p-4 sm:p-5">
        <h3 className="mb-3 text-sm font-bold text-slate-900">{arIntegrations.eta.logTitle}</h3>
        {documents.isLoading ? (
          <div className="h-3 w-40 animate-shimmer rounded" />
        ) : (documents.data ?? []).length === 0 ? (
          <p className="text-xs text-slate-500">{arIntegrations.eta.logEmpty}</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {(documents.data ?? []).map((document) => (
              <li key={document.id} className="flex flex-wrap items-center gap-2 py-2">
                <span
                  className={`rounded-md border px-2 py-0.5 text-xs ${STATUS_TONE[document.status] ?? 'border-slate-200 bg-slate-50 text-slate-600'}`}
                >
                  {arIntegrations.eta.statuses[document.status]}
                </span>
                <span className="text-xs font-medium text-slate-700">
                  {document.invoiceNumber ?? document.invoiceId.slice(0, 8)}
                </span>
                {document.etaUuid ? (
                  <span dir="ltr" className="break-all text-xs text-slate-400">
                    {document.etaUuid}
                  </span>
                ) : null}
                <span className="text-xs text-slate-400">
                  {formatCairoDateTime(document.submittedAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
