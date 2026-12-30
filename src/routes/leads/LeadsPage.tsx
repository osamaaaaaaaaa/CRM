import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { t } from '../../i18n';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDate, formatMoneyEGP, isOverdue, toWhatsAppUrl } from '../../lib/format';
import {
  formatLeadHeatLabel,
  formatSourceLabel,
  LEAD_HEAT_OPTIONS,
  LEAD_STATUS_OPTIONS,
  PRIORITY_OPTIONS,
  SOURCE_OPTIONS,
} from '../../lib/options';
import { useLeadsPageQuery, useLeadsTotalsQuery } from '../../features/leads/queries';
import type { LeadSort } from '../../features/leads/api';
import type { Lead } from '../../features/leads/types';
import { useTeamQuery } from '../../features/team/queries';
import { nameIndex } from '../../features/team/names';
import {
  useCustomFieldsQuery,
  useCustomFieldValuesQuery,
} from '../../features/customFields/queries';
import { fieldsForEntity, formatCustomValue } from '../../features/customFields/validate';
import { useUpdateLeadMutation } from '../../features/leads/mutations';
import { canWriteLeads } from '../../features/auth/permissions';
import { Button } from '../../components/ui/Button';
import { Sheet } from '../../components/ui/Sheet';
import { LeadQuickAddForm } from '../../components/leads/LeadQuickAddForm';
import { LeadStatusBadge, PriorityBadge } from '../../components/ui/Badge';
import { AnimatedCurrency, AnimatedNumber } from '../../components/ui/Motion';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { useToast } from '../../components/ui/useToast';
import { EditIcon, PhoneIcon, PlusIcon, UploadIcon, WhatsAppIcon } from '../../components/ui/Icons';
import { DataTable, type Column } from '../../components/ui/table/DataTable';
import { Pager } from '../../components/ui/table/Pager';
import { SearchField } from '../../components/ui/table/SearchField';
import { usePageClamp, useTableState } from '../../components/ui/table/useTableState';
import { EmptyState, ErrorState, NoPermissionState } from '../../components/ui/StateView';

export function LeadsPage({ tenantRole }: { tenantRole: string | null }) {
  const navigate = useNavigate();
  // The chain's viewer gate: a viewer reads the list and cannot change a status or add a lead.
  // The marketing desk writes leads and nothing else, so this screen is his to work on.
  const canWrite = canWriteLeads(tenantRole);
  const { notify } = useToast();
  const updateLead = useUpdateLeadMutation();
  const [createOpen, setCreateOpen] = useState(false);

  const state = useTableState({
    defaultSort: 'created_at',
    defaultDir: 'desc',
    filterKeys: ['status', 'priority', 'source', 'heat'],
  });

  const params = {
    page: state.page,
    pageSize: state.pageSize,
    sort: state.sort as LeadSort,
    dir: state.dir,
    search: state.search,
    status: state.filters.status ?? '',
    priority: state.filters.priority ?? '',
    source: state.filters.source ?? '',
    heat: state.filters.heat ?? '',
  };

  const leadsQuery = useLeadsPageQuery(params);
  const totalsQuery = useLeadsTotalsQuery();
  const teamQuery = useTeamQuery();
  const customFieldsQuery = useCustomFieldsQuery();

  const rows = leadsQuery.data?.rows ?? [];
  const total = leadsQuery.data?.total ?? 0;
  const page = usePageClamp(state.page, total, state.pageSize, state.setPage, leadsQuery.isSuccess);

  const leadIds = useMemo(() => rows.map((lead) => lead.id), [rows]);
  const customValuesQuery = useCustomFieldValuesQuery('lead', leadIds);

  const listFields = useMemo(
    () =>
      fieldsForEntity(customFieldsQuery.data ?? [], 'lead').filter((field) => field.show_in_list),
    [customFieldsQuery.data]
  );

  const memberNames = useMemo(() => nameIndex(teamQuery.data ?? []), [teamQuery.data]);

  const customValuesByLead = useMemo(() => {
    const map = new Map<string, Record<string, string>>();
    for (const row of customValuesQuery.data ?? []) {
      const values = map.get(row.record_id) ?? {};
      values[row.field_id] =
        row.value_date ??
        (row.value_number === null ? (row.value_text ?? '') : String(row.value_number));
      map.set(row.record_id, values);
    }
    return map;
  }, [customValuesQuery.data]);

  const totals = totalsQuery.data;

  const columns: Array<Column<Lead>> = [
    {
      key: 'name',
      header: t.leads.nameLabel,
      sortKey: 'name',
      cell: (lead) => (
        <Link to={`/leads/${lead.id}`} className="group flex items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-blue-100 bg-blue-50 text-xs font-bold text-blue-600">
            {lead.name.slice(0, 1)}
          </span>
          <div className="min-w-0">
            <p className="truncate font-semibold text-slate-900 group-hover:text-blue-600">
              {lead.name}
            </p>
            <p className="truncate text-[11px] text-slate-500">
              {lead.company_name ?? formatSourceLabel(lead.source)}
            </p>
          </div>
        </Link>
      ),
    },
    {
      key: 'phone',
      header: t.leads.phoneLabel,
      hideBelow: 'sm',
      cell: (lead) => (
        <span
          className="whitespace-nowrap text-xs font-medium text-slate-700 tabular-nums"
          dir="ltr"
        >
          {lead.phone ?? '—'}
        </span>
      ),
    },
    {
      key: 'status',
      header: t.leads.statusLabel,
      sortKey: 'status',
      cell: (lead) =>
        // A viewer reads the status; only a writer gets the inline picker.
        canWrite ? (
          <div className="min-w-[140px]">
            <SearchableSelect
              size="sm"
              value={lead.status}
              options={LEAD_STATUS_OPTIONS}
              onChange={(nextStatus) => {
                updateLead.mutate({ id: lead.id, patch: { status: nextStatus } });
                notify(t.common.toastStatusUpdated);
              }}
            />
          </div>
        ) : (
          <LeadStatusBadge status={lead.status} />
        ),
    },
    {
      key: 'priority',
      header: t.leads.priorityLabel,
      sortKey: 'priority',
      hideBelow: 'lg',
      cell: (lead) => <PriorityBadge priority={lead.priority} />,
    },
    {
      key: 'heat',
      header: t.leads.heatLabel,
      hideBelow: 'lg',
      cell: (lead) => (
        <span
          className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${
            lead.heat === 'hot'
              ? 'bg-rose-50 text-rose-600'
              : lead.heat === 'cold'
                ? 'bg-sky-50 text-sky-600'
                : 'bg-amber-50 text-amber-600'
          }`}
        >
          {formatLeadHeatLabel(lead.heat)}
        </span>
      ),
    },
    {
      key: 'amount',
      header: t.leads.expectedAmountLabel,
      sortKey: 'amount_minor',
      hideBelow: 'md',
      cell: (lead) => (
        <span className="whitespace-nowrap text-xs font-semibold text-slate-800 tabular-nums">
          {lead.amount_minor ? formatMoneyEGP(lead.amount_minor) : '—'}
        </span>
      ),
    },
    {
      key: 'followUp',
      header: t.leads.nextFollowUpLabel,
      sortKey: 'next_follow_up_at',
      hideBelow: 'md',
      cell: (lead) => (
        <span
          className={`whitespace-nowrap text-xs tabular-nums ${
            isOverdue(lead.next_follow_up_at) ? 'font-semibold text-rose-600' : 'text-slate-500'
          }`}
        >
          {formatCairoDate(lead.next_follow_up_at ?? lead.created_at)}
        </span>
      ),
    },
    {
      key: 'owner',
      header: t.leads.ownerLabel,
      hideBelow: 'lg',
      cell: (lead) =>
        lead.owner_id ? (
          <span className="whitespace-nowrap text-xs font-medium text-slate-700" dir="ltr">
            {memberNames.get(lead.owner_id) ?? '—'}
          </span>
        ) : (
          <span className="text-xs text-slate-400">{t.leads.unassignedOwner}</span>
        ),
    },
    ...listFields.map<Column<Lead>>((field) => ({
      key: `field-${field.id}`,
      header: field.label,
      hideBelow: 'lg',
      cell: (lead) => {
        const value = customValuesByLead.get(lead.id)?.[field.id] ?? '';
        return (
          <span className="block max-w-[180px] truncate text-xs text-slate-700">
            {value ? formatCustomValue(field, value) : '—'}
          </span>
        );
      },
    })),
    {
      key: 'actions',
      header: t.common.actions,
      align: 'end',
      cell: (lead) => {
        const waUrl = toWhatsAppUrl(lead.whatsapp ?? lead.phone);
        return (
          <div className="inline-flex items-center gap-1">
            {lead.phone ? (
              <a
                href={`tel:${lead.phone}`}
                title={t.common.call}
                aria-label={t.common.call}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition-all hover:border-blue-300 hover:text-blue-600"
              >
                <PhoneIcon />
              </a>
            ) : null}
            {waUrl ? (
              <a
                href={waUrl}
                target="_blank"
                rel="noreferrer"
                title={t.common.whatsapp}
                aria-label={t.common.whatsapp}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-emerald-200 bg-emerald-50 text-emerald-600 transition-all hover:bg-emerald-100"
              >
                <WhatsAppIcon />
              </a>
            ) : null}
            <Link
              to={`/leads/${lead.id}/edit`}
              title={t.common.edit}
              aria-label={t.common.edit}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition-all hover:border-slate-300 hover:text-slate-900"
            >
              <EditIcon />
            </Link>
          </div>
        );
      },
    },
  ];

  if (leadsQuery.isError && isPermissionError(leadsQuery.error)) return <NoPermissionState />;

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{t.leads.title}</h2>
          <p className="text-xs text-slate-500">{t.leads.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canWrite ? (
            <Button variant="secondary" onClick={() => navigate('/leads/import')}>
              <UploadIcon className="h-3.5 w-3.5" />
              {t.leadsImport.openButton}
            </Button>
          ) : null}
          {canWrite && total > 0 ? (
            <Button onClick={() => setCreateOpen(true)}>
              <PlusIcon />
              {t.leads.addButton}
            </Button>
          ) : null}
        </div>
      </div>

      {/* The strip describes every lead, counted and summed by the database. */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="crm-card crm-card-hover animate-card-rise stagger-1 space-y-1 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">{t.leads.totalLabel}</p>
          <p className="text-xl font-bold text-slate-900 tabular-nums">
            {totals ? <AnimatedNumber value={totals.total} /> : '—'}
          </p>
        </div>
        <div className="crm-card crm-card-hover animate-card-rise stagger-2 space-y-1 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">{t.leads.newCountLabel}</p>
          <p className="text-xl font-bold text-sky-600 tabular-nums">
            {totals ? <AnimatedNumber value={totals.newCount} /> : '—'}
          </p>
        </div>
        <div className="crm-card crm-card-hover animate-card-rise stagger-3 space-y-1 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">{t.leads.qualifiedCountLabel}</p>
          <p className="text-xl font-bold text-blue-600 tabular-nums">
            {totals ? <AnimatedNumber value={totals.qualifiedCount} /> : '—'}
          </p>
        </div>
        <div className="crm-card crm-card-hover animate-card-rise stagger-4 space-y-1 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">{t.leads.potentialValueLabel}</p>
          <p className="text-xl font-bold text-emerald-600 tabular-nums">
            {totals ? <AnimatedCurrency amountMinor={totals.potentialMinor} /> : '—'}
          </p>
        </div>
      </div>

      <div className="crm-card grid grid-cols-1 gap-2.5 rounded-xl p-3 sm:grid-cols-2 lg:grid-cols-4">
        <SearchField
          value={state.searchInput}
          onChange={state.setSearchInput}
          placeholder={t.leads.searchPlaceholder}
        />
        <SearchableSelect
          size="sm"
          value={state.filters.status ?? ''}
          onChange={(value) => state.setFilter('status', value)}
          options={[{ value: '', label: t.common.all }, ...LEAD_STATUS_OPTIONS]}
          placeholder={t.leads.filterStatusPlaceholder}
        />
        <SearchableSelect
          size="sm"
          value={state.filters.priority ?? ''}
          onChange={(value) => state.setFilter('priority', value)}
          options={[{ value: '', label: t.common.all }, ...PRIORITY_OPTIONS]}
          placeholder={t.leads.filterPriorityPlaceholder}
        />
        <SearchableSelect
          size="sm"
          value={state.filters.source ?? ''}
          onChange={(value) => state.setFilter('source', value)}
          options={[{ value: '', label: t.common.all }, ...SOURCE_OPTIONS]}
          placeholder={t.leads.filterSourcePlaceholder}
        />
        <SearchableSelect
          size="sm"
          value={state.filters.heat ?? ''}
          onChange={(value) => state.setFilter('heat', value)}
          options={[{ value: '', label: t.common.all }, ...LEAD_HEAT_OPTIONS]}
          placeholder={t.leads.filterHeatPlaceholder}
        />
      </div>

      {leadsQuery.isError && !isPermissionError(leadsQuery.error) ? (
        <ErrorState
          message={mapErrorToArabic(leadsQuery.error)}
          onRetry={() => void leadsQuery.refetch()}
        />
      ) : leadsQuery.isSuccess && total === 0 && !state.isFiltered ? (
        <EmptyState
          message={t.leads.empty}
          actionLabel={canWrite ? t.leads.addButton : undefined}
          onAction={canWrite ? () => setCreateOpen(true) : undefined}
        />
      ) : (
        <DataTable
          columns={columns}
          rows={rows}
          total={total}
          isLoading={leadsQuery.isPending}
          isFetching={leadsQuery.isFetching}
          isFiltered={state.isFiltered}
          emptyMessage={t.leads.empty}
          rowKey={(lead) => lead.id}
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
              disabled={leadsQuery.isFetching}
            />
          }
        />
      )}

      {/* Adding a lead happens over the list, so the filter and the page stay where they were. */}
      <Sheet
        open={createOpen}
        title={t.leads.quickAdd.title}
        subtitle={t.leads.quickAdd.subtitle}
        onClose={() => setCreateOpen(false)}
        footer={
          <Link
            to="/leads/new"
            className="text-xs font-semibold text-blue-600 hover:underline"
            onClick={() => setCreateOpen(false)}
          >
            {t.leads.quickAdd.fullFormLink}
          </Link>
        }
      >
        <LeadQuickAddForm onDone={() => setCreateOpen(false)} />
      </Sheet>
    </section>
  );
}
