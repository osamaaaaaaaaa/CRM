import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDate, toWhatsAppUrl } from '../../lib/format';
import { formatCityLabel } from '../../lib/options';
import { useContactsQuery } from '../../features/contacts/queries';
import { useCompaniesQuery } from '../../features/companies/queries';
import { Button } from '../../components/ui/Button';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import {
  EditIcon,
  MailIcon,
  PhoneIcon,
  PlusIcon,
  SearchIcon,
  WhatsAppIcon,
} from '../../components/ui/Icons';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  NoPermissionState,
} from '../../components/ui/StateView';

export function ContactsPage() {
  const navigate = useNavigate();
  const contactsQuery = useContactsQuery();
  const companiesQuery = useCompaniesQuery();

  const [search, setSearch] = useState('');
  const [companyFilter, setCompanyFilter] = useState('');

  const contacts = useMemo(() => contactsQuery.data ?? [], [contactsQuery.data]);
  const companyById = useMemo(
    () => new Map((companiesQuery.data ?? []).map((c) => [c.id, c])),
    [companiesQuery.data]
  );

  const companyFilterOptions = useMemo(
    () => [
      { value: '', label: ar.common.all },
      ...(companiesQuery.data ?? []).map((c) => ({ value: c.id, label: c.name })),
    ],
    [companiesQuery.data]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts.filter((c) => {
      if (companyFilter && c.company_id !== companyFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        (c.job_title?.toLowerCase().includes(q) ?? false) ||
        (c.phone?.toLowerCase().includes(q) ?? false) ||
        (c.email?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [contacts, search, companyFilter]);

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

      {contacts.length > 0 ? (
        <div className="crm-card grid grid-cols-1 sm:grid-cols-2 gap-2.5 rounded-xl p-3">
          <div className="relative">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={ar.contacts.searchPlaceholder}
              className="h-8 w-full rounded-md border border-slate-200 bg-slate-50/70 ps-8 pe-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
            <SearchIcon className="pointer-events-none absolute start-2.5 top-2 h-4 w-4 text-slate-400" />
          </div>
          <SearchableSelect
            size="sm"
            value={companyFilter}
            onChange={setCompanyFilter}
            options={companyFilterOptions}
            placeholder={ar.contacts.filterCompanyPlaceholder}
          />
        </div>
      ) : null}

      {contactsQuery.isLoading ? (
        <LoadingState />
      ) : contactsQuery.isError ? (
        isPermissionError(contactsQuery.error) ? (
          <NoPermissionState />
        ) : (
          <ErrorState
            message={mapErrorToArabic(contactsQuery.error)}
            onRetry={() => void contactsQuery.refetch()}
          />
        )
      ) : contacts.length === 0 ? (
        <EmptyState
          message={ar.contacts.empty}
          actionLabel={ar.contacts.addButton}
          onAction={() => navigate('/contacts/new')}
        />
      ) : filtered.length === 0 ? (
        <EmptyState message={ar.common.noResults} />
      ) : (
        <div className="crm-card animate-card-rise overflow-x-auto rounded-xl">
          <table className="w-full text-sm text-start">
            <thead className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold text-start">{ar.contacts.nameLabel}</th>
                <th className="px-4 py-3 font-semibold text-start">{ar.contacts.companyLabel}</th>
                <th className="px-4 py-3 font-semibold text-start">{ar.contacts.phoneLabel}</th>
                <th className="px-4 py-3 font-semibold text-start">{ar.contacts.cityLabel}</th>
                <th className="px-4 py-3 font-semibold text-start">{ar.common.createdAt}</th>
                <th className="px-4 py-3 font-semibold text-end">{ar.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((contact) => {
                const company = contact.company_id ? companyById.get(contact.company_id) : null;
                const waUrl = toWhatsAppUrl(contact.whatsapp ?? contact.phone);

                return (
                  <tr key={contact.id} className="transition-colors hover:bg-indigo-50/35">
                    <td className="px-4 py-3">
                      <Link
                        to={`/contacts/${contact.id}`}
                        className="flex items-center gap-2.5 group"
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-indigo-100 bg-indigo-50 text-xs font-bold text-indigo-600 transition-transform group-hover:scale-105">
                          {contact.name.slice(0, 1)}
                        </span>
                        <div>
                          <p className="font-semibold text-slate-900 group-hover:text-indigo-600">
                            {contact.name}
                          </p>
                          {contact.job_title ? (
                            <p className="text-xs text-slate-500">{contact.job_title}</p>
                          ) : null}
                        </div>
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {company ? (
                        <Link
                          to={`/companies/${company.id}`}
                          className="font-semibold text-indigo-600 hover:underline"
                        >
                          {company.name}
                        </Link>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-700 tabular-nums">
                      <span dir="ltr">{contact.phone ?? '—'}</span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {formatCityLabel(contact.city)}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-400">
                      {formatCairoDate(contact.created_at)}
                    </td>
                    <td className="px-4 py-3 text-end">
                      <div className="inline-flex items-center gap-1">
                        {contact.phone ? (
                          <a
                            href={`tel:${contact.phone}`}
                            title={ar.common.call}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:border-indigo-300 hover:text-indigo-600"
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
