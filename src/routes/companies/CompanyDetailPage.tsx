import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatMoneyEGP } from '../../lib/format';
import { formatCityLabel, formatIndustryLabel } from '../../lib/options';
import { useTenantImageUrlQuery } from '../../features/storage/api';
import { useCompanyQuery } from '../../features/companies/queries';
import { useDeleteCompanyMutation } from '../../features/companies/mutations';
import { useContactsPageQuery } from '../../features/contacts/queries';
import { useDealsPageQuery } from '../../features/deals/queries';
import { useInvoicesPageQuery } from '../../features/invoices/queries';
import { useQuery } from '@tanstack/react-query';
import { callRpc } from '../../lib/rpc';
import { PreviewCard } from '../../components/ui/table/PreviewCard';
import { useTenantModules } from '../../features/modules/api';
import { displayStatus } from '../../features/invoices/status';
import { InvoiceStatusBadge } from '../../components/ui/Badge';
import { MailLauncher } from '../../components/mail/MailPanel';
import type { MailTarget } from '../../features/mail/types';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/useToast';
import {
  ArrowBackIcon,
  CompaniesIcon,
  EditIcon,
  InvoicesIcon,
  PlusIcon,
  QuotationsIcon,
  TrashIcon,
} from '../../components/ui/Icons';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';

export function CompanyDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { notify } = useToast();

  const companyQuery = useCompanyQuery(id);
  const { isEnabled } = useTenantModules();

  /**
   * The three related lists are the server's, filtered to this company. They used to be the
   * whole tenant's contacts, deals and invoices loaded and then filtered in the browser, which
   * silently showed a partial company the moment the tenant passed the fetch cap.
   */
  const contactsQuery = useContactsPageQuery({
    page: 1,
    pageSize: 25,
    sort: 'name',
    dir: 'asc',
    search: '',
    companyId: id ?? '',
  });
  const dealsQuery = useDealsPageQuery({
    page: 1,
    pageSize: 25,
    sort: 'created_at',
    dir: 'desc',
    search: '',
    companyId: id ?? '',
  });
  const invoicesQuery = useInvoicesPageQuery({
    page: 1,
    pageSize: 25,
    sort: 'issue_date',
    dir: 'desc',
    search: '',
    tab: 'all',
    companyId: id ?? '',
  });
  const dealTotalsQuery = useQuery({
    queryKey: ['companies', id ?? '', 'deal_totals'],
    queryFn: () =>
      callRpc<Array<{ company_id: string; deals_count: number; total_minor: number }>>(
        'company_deal_totals',
        { p_company_ids: [id] }
      ),
    enabled: Boolean(id),
  });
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

  const PREVIEW_ROWS = 5;
  const companyContacts = (contactsQuery.data?.rows ?? []).slice(0, PREVIEW_ROWS);
  const companyDeals = (dealsQuery.data?.rows ?? []).slice(0, PREVIEW_ROWS);
  const companyInvoices = (invoicesQuery.data?.rows ?? []).slice(0, PREVIEW_ROWS);
  const contactsTotal = contactsQuery.data?.total ?? 0;
  const dealsTotal = dealsQuery.data?.total ?? 0;
  const invoicesTotal = invoicesQuery.data?.total ?? 0;
  // The company's deal value, summed by company_deal_totals, not by adding up a preview.
  const totalDealsMinor = dealTotalsQuery.data?.[0]?.total_minor ?? 0;
  // A company carries no email column of its own, so the panel opens on the first
  // contact that has one and lets him type another.
  const mailAddress = companyContacts.map((c) => c.email).find((email) => email !== null) ?? null;
  const mailTarget: MailTarget = {
    recordName: company.name,
    address: mailAddress,
    addressEditable: true,
    returnPath: `/companies/${company.id}`,
    leadId: null,
    dealId: null,
    contactId: null,
    companyId: company.id,
  };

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
            onClick={() => navigate(`/quotations/new?companyId=${company.id}`)}
          >
            <QuotationsIcon />
            {ar.quotations.addButton}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => navigate(`/invoices/new?companyId=${company.id}`)}
          >
            <InvoicesIcon />
            {ar.invoices.addButton}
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
          {isEnabled('email') ? <MailLauncher target={mailTarget} /> : null}
        </div>
      </div>

      <div className="crm-card animate-card-rise rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-13 w-13 items-center justify-center overflow-hidden rounded-xl border border-blue-100 bg-blue-50 text-blue-600">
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
            <p className="text-xl font-bold text-blue-600 tabular-nums">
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
        <PreviewCard
          title={ar.companies.contactsTabTitle}
          total={contactsTotal}
          shown={companyContacts.length}
          isLoading={contactsQuery.isLoading}
          isError={contactsQuery.isError}
          onRetry={() => void contactsQuery.refetch()}
          seeAllHref={`/contacts?company=${company.id}`}
          emptyMessage={ar.contacts.empty}
        >
          {companyContacts.length === 0 ? (
            <p className="px-4 py-4 text-xs text-slate-400">{ar.contacts.empty}</p>
          ) : (
            <div className="divide-y divide-slate-100 px-4">
              {companyContacts.map((c) => (
                <Link
                  key={c.id}
                  to={`/contacts/${c.id}`}
                  className="flex items-center justify-between py-2.5 text-xs hover:text-blue-600"
                >
                  <span className="font-semibold text-slate-800">{c.name}</span>
                  <span className="text-slate-500" dir="ltr">
                    {c.phone ?? c.job_title ?? ''}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </PreviewCard>

        <PreviewCard
          title={ar.companies.dealsTabTitle}
          total={dealsTotal}
          shown={companyDeals.length}
          isLoading={dealsQuery.isLoading}
          isError={dealsQuery.isError}
          onRetry={() => void dealsQuery.refetch()}
          seeAllHref={`/deals?company=${company.id}`}
          emptyMessage={ar.deals.empty}
        >
          {companyDeals.length === 0 ? (
            <p className="px-4 py-4 text-xs text-slate-400">{ar.deals.empty}</p>
          ) : (
            <div className="divide-y divide-slate-100 px-4">
              {companyDeals.map((d) => (
                <Link
                  key={d.id}
                  to={`/deals/${d.id}`}
                  className="flex items-center justify-between py-2.5 text-xs hover:text-blue-600"
                >
                  <span className="font-semibold text-slate-800">{d.title}</span>
                  <span className="font-bold text-blue-600 tabular-nums">
                    {formatMoneyEGP(d.amount_minor)}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </PreviewCard>
      </div>

      <PreviewCard
        title={ar.companies.invoicesTabTitle}
        total={invoicesTotal}
        shown={companyInvoices.length}
        isLoading={invoicesQuery.isLoading}
        isError={invoicesQuery.isError}
        onRetry={() => void invoicesQuery.refetch()}
        seeAllHref={`/invoices?company=${company.id}`}
        emptyMessage={ar.invoices.empty}
      >
        <div className="flex flex-wrap items-center justify-end gap-2 px-4 pt-3">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => navigate(`/invoices/new?companyId=${company.id}`)}
          >
            <PlusIcon />
            {ar.invoices.addButton}
          </Button>
        </div>
        {companyInvoices.length === 0 ? (
          <p className="px-4 py-4 text-xs text-slate-400">{ar.invoices.empty}</p>
        ) : (
          <div className="divide-y divide-slate-100 px-4">
            {companyInvoices.map((invoice) => (
              <Link
                key={invoice.id}
                to={`/invoices/${invoice.id}`}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs hover:text-blue-600"
              >
                <span className="flex items-center gap-2">
                  <span className="font-semibold text-slate-800 tabular-nums">
                    {invoice.number}
                  </span>
                  <InvoiceStatusBadge status={displayStatus(invoice)} />
                </span>
                <span className="font-bold text-blue-600 tabular-nums">
                  {formatMoneyEGP(invoice.total_minor)}
                </span>
              </Link>
            ))}
          </div>
        )}
      </PreviewCard>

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
