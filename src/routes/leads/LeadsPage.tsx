import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDate, formatMoneyEGP, isOverdue, toWhatsAppUrl } from '../../lib/format';
import {
  formatSourceLabel,
  LEAD_STATUS_OPTIONS,
  PRIORITY_OPTIONS,
  SOURCE_OPTIONS,
} from '../../lib/options';
import { useLeadsQuery } from '../../features/leads/queries';
import { useTeamQuery } from '../../features/team/queries';
import {
  useCustomFieldsQuery,
  useEntityCustomFieldValuesQuery,
} from '../../features/customFields/queries';
import { fieldsForEntity, formatCustomValue } from '../../features/customFields/validate';
import { useUpdateLeadMutation } from '../../features/leads/mutations';
import { Button } from '../../components/ui/Button';
import { PriorityBadge } from '../../components/ui/Badge';
import { AnimatedCurrency, AnimatedNumber } from '../../components/ui/Motion';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { useToast } from '../../components/ui/useToast';
import {
  EditIcon,
  PhoneIcon,
  PlusIcon,
  SearchIcon,
  UploadIcon,
  WhatsAppIcon,
} from '../../components/ui/Icons';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  NoPermissionState,
} from '../../components/ui/StateView';

export function LeadsPage() {
  const navigate = useNavigate();
  const { notify } = useToast();
  const leadsQuery = useLeadsQuery();
  const updateLead = useUpdateLeadMutation();

  const teamQuery = useTeamQuery();
  const customFieldsQuery = useCustomFieldsQuery();
  const customValuesQuery = useEntityCustomFieldValuesQuery('lead');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');

  const leads = useMemo(() => leadsQuery.data ?? [], [leadsQuery.data]);

  const listFields = useMemo(
    () =>
      fieldsForEntity(customFieldsQuery.data ?? [], 'lead').filter((field) => field.show_in_list),
    [customFieldsQuery.data]
  );

  const memberEmails = useMemo(() => {
    const map = new Map<string, string>();
    for (const member of teamQuery.data ?? []) map.set(member.user_id, member.email);
    return map;
  }, [teamQuery.data]);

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

  const filteredLeads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter((lead) => {
      if (statusFilter && lead.status !== statusFilter) return false;
      if (priorityFilter && lead.priority !== priorityFilter) return false;
      if (sourceFilter && lead.source !== sourceFilter) return false;
      if (!q) return true;
      return (
        lead.name.toLowerCase().includes(q) ||
        (lead.company_name?.toLowerCase().includes(q) ?? false) ||
        (lead.phone?.toLowerCase().includes(q) ?? false) ||
        (lead.email?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [leads, search, statusFilter, priorityFilter, sourceFilter]);

  const newCount = leads.filter((l) => l.status === 'new').length;
  const qualifiedCount = leads.filter((l) => l.status === 'qualified' || l.status === 'won').length;
  const potentialMinor = leads.reduce((acc, l) => acc + (l.amount_minor ?? 0), 0);

  const statusFilterOptions = useMemo(
    () => [{ value: '', label: ar.common.all }, ...LEAD_STATUS_OPTIONS],
    []
  );
  const priorityFilterOptions = useMemo(
    () => [{ value: '', label: ar.common.all }, ...PRIORITY_OPTIONS],
    []
  );
  const sourceFilterOptions = useMemo(
    () => [{ value: '', label: ar.common.all }, ...SOURCE_OPTIONS],
    []
  );

  return (
    <section className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{ar.leads.title}</h2>
          <p className="text-xs text-slate-500">{ar.leads.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" onClick={() => navigate('/leads/import')}>
            <UploadIcon className="h-3.5 w-3.5" />
            {ar.leadsImport.openButton}
          </Button>
          <Button onClick={() => navigate('/leads/new')}>
            <PlusIcon />
            {ar.leads.addButton}
          </Button>
        </div>
      </div>

      {/* Animated KPI Strip */}
      {leads.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="crm-card crm-card-hover animate-card-rise stagger-1 rounded-xl p-4 space-y-1">
            <p className="text-xs font-medium text-slate-500">{ar.leads.totalLabel}</p>
            <p className="text-xl font-bold text-slate-900">
              <AnimatedNumber value={leads.length} />
            </p>
          </div>
          <div className="crm-card crm-card-hover animate-card-rise stagger-2 rounded-xl p-4 space-y-1">
            <p className="text-xs font-medium text-slate-500">{ar.leads.newCountLabel}</p>
            <p className="text-xl font-bold text-sky-600">
              <AnimatedNumber value={newCount} />
            </p>
          </div>
          <div className="crm-card crm-card-hover animate-card-rise stagger-3 rounded-xl p-4 space-y-1">
            <p className="text-xs font-medium text-slate-500">{ar.leads.qualifiedCountLabel}</p>
            <p className="text-xl font-bold text-blue-600">
              <AnimatedNumber value={qualifiedCount} />
            </p>
          </div>
          <div className="crm-card crm-card-hover animate-card-rise stagger-4 rounded-xl p-4 space-y-1">
            <p className="text-xs font-medium text-slate-500">{ar.leads.potentialValueLabel}</p>
            <p className="text-xl font-bold text-emerald-600">
              <AnimatedCurrency amountMinor={potentialMinor} />
            </p>
          </div>
        </div>
      ) : null}

      {/* Filter Bar */}
      {leads.length > 0 ? (
        <div className="crm-card grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 rounded-xl p-3">
          <div className="relative">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={ar.leads.searchPlaceholder}
              className="h-8 w-full rounded-md border border-slate-200 bg-slate-50/70 ps-8 pe-3 text-xs text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-500 focus:bg-white focus:outline-none"
            />
            <SearchIcon className="pointer-events-none absolute start-2.5 top-2 h-4 w-4 text-slate-400" />
          </div>

          <SearchableSelect
            size="sm"
            value={statusFilter}
            onChange={setStatusFilter}
            options={statusFilterOptions}
            placeholder={ar.leads.filterStatusPlaceholder}
          />
          <SearchableSelect
            size="sm"
            value={priorityFilter}
            onChange={setPriorityFilter}
            options={priorityFilterOptions}
            placeholder={ar.leads.filterPriorityPlaceholder}
          />
          <SearchableSelect
            size="sm"
            value={sourceFilter}
            onChange={setSourceFilter}
            options={sourceFilterOptions}
            placeholder={ar.leads.filterSourcePlaceholder}
          />
        </div>
      ) : null}

      {/* List States */}
      {leadsQuery.isLoading ? (
        <LoadingState />
      ) : leadsQuery.isError ? (
        isPermissionError(leadsQuery.error) ? (
          <NoPermissionState />
        ) : (
          <ErrorState
            message={mapErrorToArabic(leadsQuery.error)}
            onRetry={() => void leadsQuery.refetch()}
          />
        )
      ) : leads.length === 0 ? (
        <EmptyState
          message={ar.leads.empty}
          actionLabel={ar.leads.addButton}
          onAction={() => navigate('/leads/new')}
        />
      ) : filteredLeads.length === 0 ? (
        <EmptyState message={ar.common.noResults} />
      ) : (
        <div className="crm-card animate-card-rise overflow-x-auto rounded-xl">
          <table className="w-full text-sm text-start">
            <thead className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold text-start">{ar.leads.nameLabel}</th>
                <th className="px-4 py-3 font-semibold text-start">{ar.leads.phoneLabel}</th>
                <th className="px-4 py-3 font-semibold text-start">{ar.leads.statusLabel}</th>
                <th className="px-4 py-3 font-semibold text-start">{ar.leads.priorityLabel}</th>
                <th className="px-4 py-3 font-semibold text-start">
                  {ar.leads.expectedAmountLabel}
                </th>
                <th className="px-4 py-3 font-semibold text-start">{ar.leads.nextFollowUpLabel}</th>
                <th className="px-4 py-3 font-semibold text-start">{ar.leads.ownerLabel}</th>
                {listFields.map((field) => (
                  <th key={field.id} className="px-4 py-3 font-semibold text-start">
                    {field.label}
                  </th>
                ))}
                <th className="px-4 py-3 font-semibold text-end">{ar.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLeads.map((lead) => {
                const waUrl = toWhatsAppUrl(lead.whatsapp ?? lead.phone);
                const overdue = isOverdue(lead.next_follow_up_at);

                return (
                  <tr key={lead.id} className="transition-colors hover:bg-blue-50/35">
                    <td className="px-4 py-3">
                      <Link to={`/leads/${lead.id}`} className="flex items-center gap-2.5 group">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-blue-100 bg-blue-50 text-xs font-bold text-blue-600 transition-transform duration-200 group-hover:scale-105">
                          {lead.name.slice(0, 1)}
                        </span>
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 group-hover:text-blue-600 transition-colors truncate">
                            {lead.name}
                          </p>
                          <p className="text-xs text-slate-500 truncate">
                            {lead.company_name ?? formatSourceLabel(lead.source)}
                          </p>
                        </div>
                      </Link>
                    </td>

                    <td className="px-4 py-3 text-xs font-medium text-slate-700 tabular-nums whitespace-nowrap">
                      <span dir="ltr">{lead.phone ?? '—'}</span>
                    </td>

                    <td className="px-4 py-3 min-w-[152px]">
                      <SearchableSelect
                        size="sm"
                        value={lead.status}
                        options={LEAD_STATUS_OPTIONS}
                        onChange={(nextStatus) => {
                          updateLead.mutate({ id: lead.id, patch: { status: nextStatus } });
                          notify(ar.common.toastStatusUpdated);
                        }}
                      />
                    </td>

                    <td className="px-4 py-3">
                      <PriorityBadge priority={lead.priority} />
                    </td>

                    <td className="px-4 py-3 text-xs font-semibold text-slate-800 tabular-nums whitespace-nowrap">
                      {lead.amount_minor ? formatMoneyEGP(lead.amount_minor) : '—'}
                    </td>

                    <td className="px-4 py-3 text-xs whitespace-nowrap">
                      <span className={overdue ? 'text-rose-600 font-semibold' : 'text-slate-500'}>
                        {formatCairoDate(lead.next_follow_up_at ?? lead.created_at)}
                      </span>
                    </td>

                    <td className="px-4 py-3 text-xs whitespace-nowrap">
                      {lead.owner_id ? (
                        <span className="font-medium text-slate-700" dir="ltr">
                          {memberEmails.get(lead.owner_id) ?? '—'}
                        </span>
                      ) : (
                        <span className="text-slate-400">{ar.leads.unassignedOwner}</span>
                      )}
                    </td>

                    {listFields.map((field) => {
                      const value = customValuesByLead.get(lead.id)?.[field.id] ?? '';
                      return (
                        <td
                          key={field.id}
                          className="max-w-[200px] truncate px-4 py-3 text-xs text-slate-700"
                          title={value || undefined}
                        >
                          {value ? formatCustomValue(field, value) : '—'}
                        </td>
                      );
                    })}

                    <td className="px-4 py-3 text-end">
                      <div className="inline-flex items-center gap-1">
                        {lead.phone ? (
                          <a
                            href={`tel:${lead.phone}`}
                            title={ar.common.call}
                            aria-label={ar.common.call}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition-all hover:border-blue-300 hover:text-blue-600 active:scale-95"
                          >
                            <PhoneIcon />
                          </a>
                        ) : null}
                        {waUrl ? (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noreferrer"
                            title={ar.common.whatsapp}
                            aria-label={ar.common.whatsapp}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-emerald-200 bg-emerald-50 text-emerald-600 transition-all hover:bg-emerald-100 active:scale-95"
                          >
                            <WhatsAppIcon />
                          </a>
                        ) : null}
                        <Link
                          to={`/leads/${lead.id}/edit`}
                          title={ar.common.edit}
                          aria-label={ar.common.edit}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition-all hover:border-slate-300 hover:text-slate-900 active:scale-95"
                        >
                          <EditIcon />
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
