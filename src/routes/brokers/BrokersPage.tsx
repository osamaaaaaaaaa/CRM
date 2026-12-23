import { useState } from 'react';
import { t } from '../../i18n';
import { PhoneField } from '../../components/ui/PhoneField';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatMoneyEGP, formatPercent, parseEgpToMinor } from '../../lib/format';
import { useBrokersPageQuery } from '../../features/brokers/queries';
import type { BrokerSort } from '../../features/brokers/api';
import { useCreateBrokerMutation, useUpdateBrokerMutation } from '../../features/brokers/mutations';
import type { Broker } from '../../features/brokers/types';
import { Button } from '../../components/ui/Button';
import { Input, Textarea } from '../../components/ui/Input';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { useToast } from '../../components/ui/useToast';
import { DataTable, type Column } from '../../components/ui/table/DataTable';
import { Pager } from '../../components/ui/table/Pager';
import { SearchField } from '../../components/ui/table/SearchField';
import { usePageClamp, useTableState } from '../../components/ui/table/useTableState';
import { EmptyState, ErrorState, NoPermissionState } from '../../components/ui/StateView';

const COMMISSION_OPTIONS = [
  { value: 'percent', label: t.realEstate.brokers.commissionPercentLabel },
  { value: 'amount', label: t.realEstate.brokers.commissionAmountLabel },
];

export function BrokersPage() {
  const state = useTableState({ defaultSort: 'name', defaultDir: 'asc', filterKeys: ['active'] });
  const brokersQuery = useBrokersPageQuery({
    page: state.page,
    pageSize: state.pageSize,
    sort: state.sort as BrokerSort,
    dir: state.dir,
    search: state.search,
    activeOnly: state.filters.active === '1',
  });
  const createBroker = useCreateBrokerMutation();
  const updateBroker = useUpdateBrokerMutation();
  const { notify } = useToast();
  const [editing, setEditing] = useState<Broker | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  const rows = brokersQuery.data?.rows ?? [];
  const total = brokersQuery.data?.total ?? 0;
  const page = usePageClamp(
    state.page,
    total,
    state.pageSize,
    state.setPage,
    brokersQuery.isSuccess
  );

  function commissionLine(broker: Broker): string {
    // A percentage carries the percent sign and an amount carries the currency, each written
    // once by the formatter, so the two commission kinds cannot be read for each other.
    if (broker.commission_type === 'percent') {
      return formatPercent(broker.commission_percent ?? 0);
    }
    return formatMoneyEGP(broker.commission_amount_minor ?? 0);
  }

  const columns: Array<Column<Broker>> = [
    {
      key: 'name',
      header: t.realEstate.brokers.colName,
      sortKey: 'name',
      cell: (broker) => (
        <div className="min-w-0">
          <p className="font-semibold text-slate-900">{broker.name}</p>
          {broker.company_name ? (
            <p className="text-[11px] text-slate-400">{broker.company_name}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'phone',
      header: t.realEstate.brokers.colPhone,
      cell: (broker) => (
        <span className="text-xs text-slate-600 tabular-nums" dir="ltr">
          {broker.phone ?? '—'}
        </span>
      ),
    },
    {
      key: 'commission',
      header: t.realEstate.brokers.colCommission,
      hideBelow: 'sm',
      cell: (broker) => <span className="text-xs text-slate-600">{commissionLine(broker)}</span>,
    },
    {
      key: 'active',
      header: t.realEstate.brokers.colActive,
      cell: (broker) => (
        <span
          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
            broker.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
          }`}
        >
          {broker.is_active ? t.realEstate.brokers.activeYes : t.realEstate.brokers.activeNo}
        </span>
      ),
    },
    {
      key: 'actions',
      header: t.common.actions,
      align: 'end',
      cell: (broker) => (
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            setEditing(broker);
            setDialogOpen(true);
          }}
        >
          {t.realEstate.brokers.editButton}
        </Button>
      ),
    },
  ];

  if (brokersQuery.isError && isPermissionError(brokersQuery.error)) return <NoPermissionState />;

  return (
    <section className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-bold text-slate-900">{t.realEstate.brokers.title}</h2>
          <p className="text-xs text-slate-500">{t.realEstate.brokers.subtitle}</p>
        </div>
        <Button
          onClick={() => {
            setEditing(null);
            setDialogOpen(true);
          }}
        >
          {t.realEstate.brokers.newButton}
        </Button>
      </div>

      <div className="crm-card grid grid-cols-1 gap-2.5 rounded-xl p-3 sm:grid-cols-2">
        <SearchField
          value={state.searchInput}
          onChange={state.setSearchInput}
          placeholder={t.realEstate.brokers.searchPlaceholder}
        />
        <SearchableSelect
          size="sm"
          value={state.filters.active === '1' ? '1' : ''}
          onChange={(value) => state.setFilter('active', value)}
          options={[
            { value: '', label: t.common.all },
            { value: '1', label: t.realEstate.brokers.activeYes },
          ]}
        />
      </div>

      {brokersQuery.isError && !isPermissionError(brokersQuery.error) ? (
        <ErrorState
          message={mapErrorToArabic(brokersQuery.error)}
          onRetry={() => void brokersQuery.refetch()}
        />
      ) : brokersQuery.isSuccess && total === 0 && !state.isFiltered ? (
        <div className="crm-card rounded-xl">
          <EmptyState message={t.realEstate.brokers.empty} />
        </div>
      ) : (
        <DataTable
          columns={columns}
          rows={rows}
          total={total}
          isLoading={brokersQuery.isPending}
          isFetching={brokersQuery.isFetching}
          isFiltered={state.isFiltered}
          emptyMessage={t.realEstate.brokers.empty}
          rowKey={(broker) => broker.id}
          sort={state.sort}
          dir={state.dir}
          onSort={(key) => state.setSort(key)}
          footer={
            <Pager
              page={page}
              pageSize={state.pageSize}
              total={total}
              onPage={state.setPage}
              onPageSize={state.setPageSize}
              disabled={brokersQuery.isFetching}
            />
          }
        />
      )}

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
                  .then(() => notify(t.realEstate.brokers.savedToast))
              : createBroker
                  .mutateAsync(payload)
                  .then(() => notify(t.realEstate.brokers.createdToast));
            return action.then(
              () => setDialogOpen(false),
              (error) => notify(mapErrorToArabic(error, 'save'))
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
          {broker ? t.realEstate.brokers.editTitle : t.realEstate.brokers.dialogTitle}
        </h3>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            label={t.realEstate.brokers.nameLabel}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <PhoneField
            label={t.realEstate.brokers.phoneLabel}
            name="broker_phone"
            value={phone}
            onChange={setPhone}
          />
          <Input
            label={t.realEstate.brokers.emailLabel}
            dir="ltr"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <Input
            label={t.realEstate.brokers.companyLabel}
            value={company}
            onChange={(event) => setCompany(event.target.value)}
          />
          <SearchableSelect
            label={t.realEstate.brokers.commissionTypeLabel}
            value={commissionType}
            onChange={setCommissionType}
            options={COMMISSION_OPTIONS}
          />
          {commissionType === 'percent' ? (
            <Input
              label={t.realEstate.brokers.commissionPercentLabel}
              type="number"
              min={0}
              max={100}
              value={percent}
              onChange={(event) => setPercent(event.target.value)}
            />
          ) : (
            <Input
              label={t.realEstate.brokers.commissionAmountLabel}
              type="number"
              min={0}
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
            />
          )}
        </div>

        <Textarea
          label={t.realEstate.brokers.notesLabel}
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
          <span>{t.realEstate.brokers.activeLabel}</span>
        </label>

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
          <Button variant="secondary" onClick={onClose}>
            {t.realEstate.brokers.cancelButton}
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
            {t.realEstate.brokers.saveButton}
          </Button>
        </div>
      </div>
    </div>
  );
}
