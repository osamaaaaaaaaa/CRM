import { useMemo, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Input, Textarea } from '../../../components/ui/Input';
import { SearchableSelect, type SelectOption } from '../../../components/ui/SearchableSelect';
import { useToast } from '../../../components/ui/useToast';
import { useContactsQuery } from '../../contacts/queries';
import { useDealsQuery } from '../../deals/queries';
import { useInvoicesQuery } from '../../invoices/queries';
import { useLeadsQuery } from '../../leads/queries';
import { useWhatsAppMessagesQuery } from '../queries';
import { useSendWhatsAppMutation } from '../mutations';
import { arIntegrations } from '../strings';
import type { RecordType } from '../types';
import { formatCairoDateTime } from '../../../lib/format';
import { NotConnectedNotice } from './NotConnectedNotice';

const RECORD_TYPES: RecordType[] = ['lead', 'deal', 'contact', 'invoice', 'company'];

const STATUS_TONE: Record<string, string> = {
  sent: 'border-sky-200 bg-sky-50 text-sky-700',
  delivered: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  read: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  failed: 'border-rose-200 bg-rose-50 text-rose-700',
  received: 'border-slate-200 bg-slate-100 text-slate-600',
  queued: 'border-amber-200 bg-amber-50 text-amber-700',
};

export function WhatsAppTab({
  connected,
  canManage,
  onOpenConnections,
}: {
  connected: boolean;
  canManage: boolean;
  onOpenConnections: () => void;
}) {
  const { notify } = useToast();
  const leads = useLeadsQuery();
  const deals = useDealsQuery();
  const contacts = useContactsQuery();
  const invoices = useInvoicesQuery();
  const messages = useWhatsAppMessagesQuery();
  const send = useSendWhatsAppMutation();

  const [type, setType] = useState<RecordType>('lead');
  const [recordId, setRecordId] = useState('');
  const [phone, setPhone] = useState('');
  const [body, setBody] = useState('');

  const options = useMemo<SelectOption[]>(() => {
    switch (type) {
      case 'lead':
        return (leads.data ?? []).map((row) => ({
          value: row.id,
          label: row.name,
          sublabel: row.phone ?? undefined,
        }));
      case 'deal':
        return (deals.data ?? []).map((row) => ({ value: row.id, label: row.title }));
      case 'contact':
        return (contacts.data ?? []).map((row) => ({
          value: row.id,
          label: row.name,
          sublabel: row.phone ?? undefined,
        }));
      case 'invoice':
        return (invoices.data ?? []).map((row) => ({
          value: row.id,
          label: row.number,
          sublabel: row.buyer_name,
        }));
      default:
        return [];
    }
  }, [type, leads.data, deals.data, contacts.data, invoices.data]);

  function pickRecord(next: string) {
    setRecordId(next);
    const found =
      type === 'lead'
        ? leads.data?.find((row) => row.id === next)
        : type === 'contact'
          ? contacts.data?.find((row) => row.id === next)
          : null;
    const number = found && 'phone' in found ? found.phone : null;
    if (number) setPhone(number);
  }

  async function onSend() {
    if (!recordId || phone.trim() === '' || body.trim() === '') {
      notify(arIntegrations.messages.missingFields);
      return;
    }
    try {
      const result = await send.mutateAsync({ recordType: type, recordId, phone, body });
      if (result.ok) {
        notify(arIntegrations.whatsapp.sent);
        setBody('');
      } else {
        notify(`${arIntegrations.whatsapp.failed} ${result.error ?? ''}`.trim());
      }
    } catch {
      notify(arIntegrations.messages.providerError);
    }
  }

  return (
    <div className="space-y-4">
      {!connected ? (
        <NotConnectedNotice
          provider={arIntegrations.tabs.whatsapp}
          onOpenConnections={onOpenConnections}
        />
      ) : null}

      <section className="crm-card rounded-xl p-4 sm:p-5">
        <h3 className="text-sm font-bold text-slate-900">{arIntegrations.whatsapp.title}</h3>
        <p className="mt-1 text-xs text-slate-500">{arIntegrations.whatsapp.subtitle}</p>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <SearchableSelect
            label={arIntegrations.whatsapp.recordType}
            value={type}
            options={RECORD_TYPES.map((item) => ({
              value: item,
              label: arIntegrations.whatsapp.types[item],
            }))}
            disabled={!canManage}
            onChange={(next) => {
              setType(next as RecordType);
              setRecordId('');
            }}
          />
          <SearchableSelect
            label={arIntegrations.whatsapp.record}
            value={recordId}
            options={options}
            disabled={!canManage}
            onChange={pickRecord}
          />
          <Input
            label={arIntegrations.whatsapp.phone}
            dir="ltr"
            placeholder="+201001234567"
            value={phone}
            disabled={!canManage}
            onChange={(event) => setPhone(event.target.value)}
          />
        </div>

        <div className="mt-3">
          <Textarea
            label={arIntegrations.whatsapp.body}
            rows={4}
            placeholder={arIntegrations.whatsapp.bodyPlaceholder}
            value={body}
            disabled={!canManage}
            onChange={(event) => setBody(event.target.value)}
          />
        </div>

        <p className="mt-2 text-xs leading-relaxed text-slate-500">
          {arIntegrations.whatsapp.windowNote}
        </p>

        {canManage ? (
          <div className="mt-3 flex justify-end">
            <Button onClick={() => void onSend()} disabled={send.isPending || !connected}>
              {send.isPending ? arIntegrations.whatsapp.sending : arIntegrations.whatsapp.send}
            </Button>
          </div>
        ) : null}
      </section>

      <section className="crm-card rounded-xl p-4 sm:p-5">
        <h3 className="mb-3 text-sm font-bold text-slate-900">
          {arIntegrations.whatsapp.logTitle}
        </h3>
        {messages.isLoading ? (
          <div className="h-3 w-48 animate-shimmer rounded" />
        ) : (messages.data ?? []).length === 0 ? (
          <p className="text-xs text-slate-500">{arIntegrations.whatsapp.logEmpty}</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {(messages.data ?? []).map((message) => (
              <li key={message.id} className="space-y-1 py-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs text-slate-600">
                    {arIntegrations.whatsapp.direction[message.direction]}
                  </span>
                  <span
                    className={`rounded-md border px-2 py-0.5 text-xs ${STATUS_TONE[message.status] ?? 'border-slate-200 bg-slate-50 text-slate-600'}`}
                  >
                    {arIntegrations.whatsapp.statuses[message.status]}
                  </span>
                  <span dir="ltr" className="text-xs text-slate-500">
                    {message.phone}
                  </span>
                  <span className="text-xs text-slate-400">
                    {formatCairoDateTime(message.createdAt)}
                  </span>
                </div>
                <p className="break-words text-xs leading-relaxed text-slate-700">{message.body}</p>
                {message.error ? (
                  <p className="break-words text-xs text-rose-600">{message.error}</p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
