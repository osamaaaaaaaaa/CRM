import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatMoneyEGP } from '../../lib/format';
import { formatCityLabel, formatIndustryLabel } from '../../lib/options';
import { useTenantImageUrlQuery } from '../../features/storage/api';
import { useCompanyQuery } from '../../features/companies/queries';
import { useDeleteCompanyMutation } from '../../features/companies/mutations';
import { useContactsQuery } from '../../features/contacts/queries';
import { useDealsQuery } from '../../features/deals/queries';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/useToast';
import {
  ArrowBackIcon,
  CompaniesIcon,
  EditIcon,
  PlusIcon,
  TrashIcon,
} from '../../components/ui/Icons';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';

export function CompanyDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { notify } = useToast();

  const companyQuery = useCompanyQuery(id);
  const contactsQuery = useContactsQuery();
  const dealsQuery = useDealsQuery();
  const deleteCompany = useDeleteCompanyMutation();

  const [deleteOpen, setDeleteOpen] = useState(false);

  const company = companyQuery.data;
  const logoQuery = useTenantImageUrlQuery(company?.logo_path);
  const logoUrl = company?.logo_path ? (logoQuery.data ?? null) : null;

  if (companyQuery.isLoading) return <LoadingState />;
  if (companyQuery.isError) {
    if (isPermissionError(companyQuery.error)) return <NoPermissionState />;
    return (
      <ErrorState
        message={mapErrorToArabic(companyQuery.error)}
        onRetry={() => void companyQuery.refetch()}
      />
    );
  }
  if (!company) return <NoPermissionState />;

  const companyContacts = (contactsQuery.data ?? []).filter((c) => c.company_id === company.id);
  const companyDeals = (dealsQuery.data ?? []).filter((d) => d.company_id === company.id);
  const totalDealsMinor = companyDeals.reduce((acc, d) => acc + d.amount_minor, 0);

  async function handleDelete() {
    if (!company) return;
    await deleteCompany.mutateAsync(company.id);
    notify(ar.common.toastDeleted);
    navigate('/companies', { replace: true });
  }

  return (
    <section className="max-w-5xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/companies"
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 shadow-2xs hover:bg-slate-50 hover:text-slate-900"
        >
          <ArrowBackIcon />
          <span>{ar.companies.backToCompanies}</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => navigate(`/contacts/new?companyId=${company.id}`)}
          >
            <PlusIcon />
            {ar.contacts.addButton}
          </Button>
          <Button size="sm" onClick={() => navigate(`/deals/new?companyId=${company.id}`)}>
            <PlusIcon />
            {ar.deals.addButton}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => navigate(`/companies/${company.id}/edit`)}
          >
            <EditIcon />
            {ar.common.edit}
          </Button>
          <Button variant="danger" size="sm" onClick={() => setDeleteOpen(true)}>
            <TrashIcon />
            {ar.common.delete}
          </Button>
        </div>
      </div>

      <div className="crm-card animate-card-rise rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-13 w-13 items-center justify-center overflow-hidden rounded-xl border border-indigo-100 bg-indigo-50 text-indigo-600">
              {logoUrl ? (
                <img src={logoUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                <CompaniesIcon className="h-6 w-6" />
              )}
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">{company.name}</h2>
              <p className="text-xs text-slate-500">
                {formatIndustryLabel(company.industry)} • {formatCityLabel(company.city)}
              </p>
            </div>
          </div>

          <div className="text-end">
            <p className="text-xs text-slate-400">{ar.companies.totalDealsValueLabel}</p>
            <p className="text-xl font-bold text-indigo-600 tabular-nums">
              {formatMoneyEGP(totalDealsMinor)}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div>
            <p className="text-slate-400">{ar.companies.taxNumberLabel}</p>
            <p className="font-semibold text-slate-800 tabular-nums">{company.tax_number ?? '—'}</p>
          </div>
          <div>
            <p className="text-slate-400">{ar.companies.commercialRegisterLabel}</p>
            <p className="font-semibold text-slate-800 tabular-nums">
              {company.commercial_register ?? '—'}
            </p>
          </div>
          <div>
            <p className="text-slate-400">{ar.companies.annualRevenueLabel}</p>
            <p className="font-semibold text-slate-800 tabular-nums">
              {company.annual_revenue_minor ? formatMoneyEGP(company.annual_revenue_minor) : '—'}
            </p>
          </div>
          <div>
            <p className="text-slate-400">{ar.companies.phoneLabel}</p>
            <p className="font-semibold text-slate-800 tabular-nums" dir="ltr">
              {company.phone ?? '—'}
            </p>
          </div>
        </div>

        {company.address || company.notes ? (
          <div className="border-t border-slate-100 pt-4 space-y-2 text-xs">
            {company.address ? <p className="text-slate-700">{company.address}</p> : null}
            {company.notes ? (
              <p className="text-slate-500 whitespace-pre-wrap">{company.notes}</p>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="crm-card animate-card-rise stagger-2 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900">{ar.companies.contactsTabTitle}</h3>
          {companyContacts.length === 0 ? (
            <p className="py-4 text-xs text-slate-400">{ar.contacts.empty}</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {companyContacts.map((c) => (
                <Link
                  key={c.id}
                  to={`/contacts/${c.id}`}
                  className="flex items-center justify-between py-2.5 text-xs hover:text-indigo-600"
                >
                  <span className="font-semibold text-slate-800">{c.name}</span>
                  <span className="text-slate-500" dir="ltr">
                    {c.phone ?? c.job_title ?? ''}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="crm-card animate-card-rise stagger-3 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900">{ar.companies.dealsTabTitle}</h3>
          {companyDeals.length === 0 ? (
            <p className="py-4 text-xs text-slate-400">{ar.deals.empty}</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {companyDeals.map((d) => (
                <Link
                  key={d.id}
                  to={`/deals/${d.id}`}
                  className="flex items-center justify-between py-2.5 text-xs hover:text-indigo-600"
                >
                  <span className="font-semibold text-slate-800">{d.title}</span>
                  <span className="font-bold text-indigo-600 tabular-nums">
                    {formatMoneyEGP(d.amount_minor)}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        title={ar.companies.deleteConfirmTitle}
        message={ar.companies.deleteConfirmMessage}
        isPending={deleteCompany.isPending}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteOpen(false)}
      />
    </section>
  );
}
