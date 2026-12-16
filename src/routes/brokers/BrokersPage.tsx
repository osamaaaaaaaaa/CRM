import { useState } from 'react';
import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatMoneyEGP, parseEgpToMinor } from '../../lib/format';
import { useBrokersQuery } from '../../features/brokers/queries';
import { useCreateBrokerMutation, useUpdateBrokerMutation } from '../../features/brokers/mutations';
import type { Broker } from '../../features/brokers/types';
import { Button } from '../../components/ui/Button';
import { Input, Textarea } from '../../components/ui/Input';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { useToast } from '../../components/ui/useToast';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  NoPermissionState,
} from '../../components/ui/StateView';

const COMMISSION_OPTIONS = [
  { value: 'percent', label: ar.realEstate.brokers.commissionPercentLabel },
  { value: 'amount', label: ar.realEstate.brokers.commissionAmountLabel },
];

export function BrokersPage() {
  const brokersQuery = useBrokersQuery();
  const createBroker = useCreateBrokerMutation();
  const updateBroker = useUpdateBrokerMutation();
  const { notify } = useToast();
  const [editing, setEditing] = useState<Broker | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  if (brokersQuery.isLoading) return <LoadingState />;
  if (brokersQuery.isError) {
    if (isPermissionError(brokersQuery.error)) return <NoPermissionState />;
    return (
      <ErrorState
        message={mapErrorToArabic(brokersQuery.error)}
        onRetry={() => void brokersQuery.refetch()}
      />
    );
  }

  const brokers = brokersQuery.data ?? [];

  function commissionLine(broker: Broker): string {
    if (broker.commission_type === 'percent') {
      return fillTemplate(ar.realEstate.brokers.percent, { value: broker.commission_percent ?? 0 });
    }
    return fillTemplate(ar.realEstate.brokers.amount, {
      value: formatMoneyEGP(broker.commission_amount_minor ?? 0),
    });
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-bold text-slate-900">{ar.realEstate.brokers.title}</h2>
          <p className="text-xs text-slate-500">{ar.realEstate.brokers.subtitle}</p>
        </div>
        <Button
          onClick={() => {
            setEditing(null);
            setDialogOpen(true);
          }}
        >
          {ar.realEstate.brokers.newButton}
        </Button>
      </div>

      <div className="crm-card overflow-hidden rounded-xl">
        {brokers.length === 0 ? (
          <EmptyState message={ar.realEstate.brokers.empty} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-sm">
              <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2 text-start font-semibold">
                    {ar.realEstate.brokers.colName}
                  </th>
                  <th className="px-4 py-2 text-start font-semibold">
                    {ar.realEstate.brokers.colPhone}
                  </th>
                  <th className="px-4 py-2 text-start font-semibold">
                    {ar.realEstate.brokers.colCommission}
                  </th>
                  <th className="px-4 py-2 text-start font-semibold">
                    {ar.realEstate.brokers.colActive}
                  </th>
                  <th className="px-4 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {brokers.map((broker) => (
                  <tr key={broker.id} className="hover:bg-blue-50/30">
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {broker.name}
                      {broker.company_name ? (
                        <span className="block text-[11px] font-normal text-slate-400">
                          {broker.company_name}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-slate-600" dir="ltr">
                      {broker.phone ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{commissionLine(broker)}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          broker.is_active
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {broker.is_active
                          ? ar.realEstate.brokers.activeYes
                          : ar.realEstate.brokers.activeNo}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-end">
                      <Button
                        variant="secondary"
                        onClick={() => {
                          setEditing(broker);
                          setDialogOpen(true);
                        }}
                      >
                        {ar.realEstate.brokers.editButton}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {dialogOpen ? (
        <BrokerDialog
          broker={editing}
          busy={createBroker.isPending || updateBroker.isPending}
          onClose={() => setDialogOpen(false)}
          onSubmit={(values) => {
            const payload = {
              name: values.name.trim(),
              phone: values.phone.trim() || null,
              email: values.email.trim() || null,
              company_name: values.company.trim() || null,
              commission_type: values.commissionType,
              commission_percent:
                values.commissionType === 'percent' ? Number(values.percent) || 0 : null,
              commission_amount_minor:
                values.commissionType === 'amount' ? parseEgpToMinor(values.amount) : null,
              notes: values.notes.trim() || null,
              is_active: values.isActive,
            };
            const action = editing
              ? updateBroker
                  .mutateAsync({ id: editing.id, patch: payload })
                  .then(() => notify(ar.realEstate.brokers.savedToast))
              : createBroker
                  .mutateAsync(payload)
                  .then(() => notify(ar.realEstate.brokers.createdToast));
            return action.then(
              () => setDialogOpen(false),
              (error) => notify(mapErrorToArabic(error))
            );
          }}
        />
      ) : null}
    </section>
  );
}

interface BrokerDialogProps {
  broker: Broker | null;
  busy: boolean;
  onClose: () => void;
  onSubmit: (values: {
    name: string;
    phone: string;
    email: string;
    company: string;
    commissionType: string;
    percent: string;
    amount: string;
    notes: string;
    isActive: boolean;
  }) => void;
}

function BrokerDialog({ broker, busy, onClose, onSubmit }: BrokerDialogProps) {
  const [name, setName] = useState(broker?.name ?? '');
  const [phone, setPhone] = useState(broker?.phone ?? '');
  const [email, setEmail] = useState(broker?.email ?? '');
  const [company, setCompany] = useState(broker?.company_name ?? '');
  const [commissionType, setCommissionType] = useState(broker?.commission_type ?? 'percent');
  const [percent, setPercent] = useState(String(broker?.commission_percent ?? ''));
  const [amount, setAmount] = useState(
    broker?.commission_amount_minor ? String(broker.commission_amount_minor / 100) : ''
  );
  const [notes, setNotes] = useState(broker?.notes ?? '');
  const [isActive, setIsActive] = useState(broker?.is_active ?? true);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-6">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-lg space-y-4 rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl"
      >
        <h3 className="text-sm font-bold text-slate-900">
          {broker ? ar.realEstate.brokers.editTitle : ar.realEstate.brokers.dialogTitle}
        </h3>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            label={ar.realEstate.brokers.nameLabel}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <Input
            label={ar.realEstate.brokers.phoneLabel}
            dir="ltr"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
          />
          <Input
            label={ar.realEstate.brokers.emailLabel}
            dir="ltr"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <Input
            label={ar.realEstate.brokers.companyLabel}
            value={company}
            onChange={(event) => setCompany(event.target.value)}
          />
          <SearchableSelect
            label={ar.realEstate.brokers.commissionTypeLabel}
            value={commissionType}
            onChange={setCommissionType}
            options={COMMISSION_OPTIONS}
          />
          {commissionType === 'percent' ? (
            <Input
              label={ar.realEstate.brokers.commissionPercentLabel}
              type="number"
              min={0}
              max={100}
              value={percent}
              onChange={(event) => setPercent(event.target.value)}
            />
          ) : (
            <Input
              label={ar.realEstate.brokers.commissionAmountLabel}
              type="number"
              min={0}
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
            />
          )}
        </div>

        <Textarea
          label={ar.realEstate.brokers.notesLabel}
          rows={2}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
        />

        <label className="inline-flex cursor-pointer items-center gap-2.5 text-xs font-medium text-slate-700">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(event) => setIsActive(event.target.checked)}
            className="h-4 w-4 appearance-none rounded border border-slate-300 bg-white checked:border-emerald-600 checked:bg-emerald-600"
          />
          <span>{ar.realEstate.brokers.activeLabel}</span>
        </label>

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
          <Button variant="secondary" onClick={onClose}>
            {ar.realEstate.brokers.cancelButton}
          </Button>
          <Button
            disabled={busy || !name.trim()}
            onClick={() =>
              onSubmit({
                name,
                phone,
                email,
                company,
                commissionType,
                percent,
                amount,
                notes,
                isActive,
              })
            }
          >
            {ar.realEstate.brokers.saveButton}
          </Button>
        </div>
      </div>
    </div>
  );
}
