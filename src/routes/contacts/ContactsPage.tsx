import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDate, toWhatsAppUrl } from '../../lib/format';
import { formatCityLabel } from '../../lib/options';
import { useCompaniesQuery } from '../../features/companies/queries';
import { useContactsPageQuery } from '../../features/contacts/queries';
import type { ContactSort } from '../../features/contacts/api';
import type { Contact } from '../../features/contacts/types';
import { Button } from '../../components/ui/Button';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { EditIcon, MailIcon, PhoneIcon, PlusIcon, WhatsAppIcon } from '../../components/ui/Icons';
import { DataTable, type Column } from '../../components/ui/table/DataTable';
import { Pager } from '../../components/ui/table/Pager';
import { SearchField } from '../../components/ui/table/SearchField';
import { usePageClamp, useTableState } from '../../components/ui/table/useTableState';
import { EmptyState, ErrorState, NoPermissionState } from '../../components/ui/StateView';

export function ContactsPage() {
  const navigate = useNavigate();
  const companiesQuery = useCompaniesQuery();
  const state = useTableState({
    defaultSort: 'created_at',
    defaultDir: 'desc',
    filterKeys: ['company'],
  });

  const params = {
    page: state.page,
    pageSize: state.pageSize,
    sort: state.sort as ContactSort,
    dir: state.dir,
    search: state.search,
    companyId: state.filters.company ?? '',
  };

  const contactsQuery = useContactsPageQuery(params);
  const rows = contactsQuery.data?.rows ?? [];
  const total = contactsQuery.data?.total ?? 0;
  const page = usePageClamp(
    state.page,
    total,
    state.pageSize,
    state.setPage,
    contactsQuery.isSuccess
  );

  const companyById = useMemo(
    () => new Map((companiesQuery.data ?? []).map((company) => [company.id, company])),
    [companiesQuery.data]
  );

  const columns: Array<Column<Contact>> = [
    {
      key: 'name',
      header: ar.contacts.nameLabel,
      sortKey: 'name',
      cell: (contact) => (
        <Link to={`/contacts/${contact.id}`} className="group flex items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-blue-100 bg-blue-50 text-xs font-bold text-blue-600">
            {contact.name.slice(0, 1)}
          </span>
          <div className="min-w-0">
            <p className="truncate font-semibold text-slate-900 group-hover:text-blue-600">
              {contact.name}
            </p>
            {contact.job_title ? (
              <p className="truncate text-[11px] text-slate-500">{contact.job_title}</p>
            ) : null}
          </div>
        </Link>
      ),
    },
    {
      key: 'company',
      header: ar.contacts.companyLabel,
      hideBelow: 'md',
      cell: (contact) => {
        const company = contact.company_id ? companyById.get(contact.company_id) : null;
        return company ? (
          <Link
            to={`/companies/${company.id}`}
            className="text-xs font-semibold text-blue-600 hover:underline"
          >
            {company.name}
          </Link>
        ) : (
          <span className="text-xs text-slate-400">—</span>
        );
      },
    },
    {
      key: 'phone',
      header: ar.contacts.phoneLabel,
      cell: (contact) => (
        <span
          className="whitespace-nowrap text-xs font-medium text-slate-700 tabular-nums"
          dir="ltr"
        >
          {contact.phone ?? '—'}
        </span>
      ),
    },
    {
      key: 'city',
      header: ar.contacts.cityLabel,
      sortKey: 'city',
      hideBelow: 'sm',
      cell: (contact) => (
        <span className="text-xs text-slate-500">{formatCityLabel(contact.city)}</span>
      ),
    },
    {
      key: 'created',
      header: ar.common.createdAt,
      sortKey: 'created_at',
      hideBelow: 'lg',
      cell: (contact) => (
        <span className="whitespace-nowrap text-xs text-slate-400 tabular-nums">
          {formatCairoDate(contact.created_at)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: ar.common.actions,
      align: 'end',
      cell: (contact) => {
        const waUrl = toWhatsAppUrl(contact.whatsapp ?? contact.phone);
        return (
          <div className="inline-flex items-center gap-1">
            {contact.phone ? (
              <a
                href={`tel:${contact.phone}`}
                title={ar.common.call}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:border-blue-300 hover:text-blue-600"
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
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-emerald-200 bg-emerald-50 text-emerald-600 hover:bg-emerald-100"
              >
                <WhatsAppIcon />
              </a>
            ) : null}
            {contact.email ? (
              <a
                href={`mailto:${contact.email}`}
                title={ar.common.email}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:text-slate-900"
              >
                <MailIcon />
              </a>
            ) : null}
            <Link
              to={`/contacts/${contact.id}/edit`}
              title={ar.common.edit}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:text-slate-900"
            >
              <EditIcon />
            </Link>
          </div>
        );
      },
    },
  ];

  if (contactsQuery.isError && isPermissionError(contactsQuery.error)) return <NoPermissionState />;

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{ar.contacts.title}</h2>
          <p className="text-xs text-slate-500">{ar.contacts.subtitle}</p>
        </div>
        <Button onClick={() => navigate('/contacts/new')}>
          <PlusIcon />
          {ar.contacts.addButton}
        </Button>
      </div>

      <div className="crm-card grid grid-cols-1 gap-2.5 rounded-xl p-3 sm:grid-cols-2">
        <SearchField
          value={state.searchInput}
          onChange={state.setSearchInput}
          placeholder={ar.contacts.searchPlaceholder}
        />
        <SearchableSelect
          size="sm"
          value={state.filters.company ?? ''}
          onChange={(value) => state.setFilter('company', value)}
          options={[
            { value: '', label: ar.common.all },
            ...(companiesQuery.data ?? []).map((company) => ({
              value: company.id,
              label: company.name,
            })),
          ]}
          placeholder={ar.contacts.filterCompanyPlaceholder}
        />
      </div>

      {contactsQuery.isError && !isPermissionError(contactsQuery.error) ? (
        <ErrorState
          message={mapErrorToArabic(contactsQuery.error)}
          onRetry={() => void contactsQuery.refetch()}
        />
      ) : contactsQuery.isSuccess && total === 0 && !state.isFiltered ? (
        <EmptyState
          message={ar.contacts.empty}
          actionLabel={ar.contacts.addButton}
          onAction={() => navigate('/contacts/new')}
        />
      ) : (
        <DataTable
          columns={columns}
          rows={rows}
          total={total}
          isLoading={contactsQuery.isPending}
          isFetching={contactsQuery.isFetching}
          isFiltered={state.isFiltered}
          emptyMessage={ar.contacts.empty}
          rowKey={(contact) => contact.id}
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
              disabled={contactsQuery.isFetching}
            />
          }
        />
      )}
    </section>
  );
}
