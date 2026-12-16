import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDateTime, formatMoneyEGP, toWhatsAppUrl } from '../../lib/format';
import { formatActivityKind, formatCityLabel, formatSourceLabel } from '../../lib/options';
import { useContactQuery } from '../../features/contacts/queries';
import { useDeleteContactMutation } from '../../features/contacts/mutations';
import { useCompaniesQuery } from '../../features/companies/queries';
import { useDealsQuery } from '../../features/deals/queries';
import { useActivitiesQuery } from '../../features/activities/queries';
import { useTenantModules } from '../../features/modules/api';
import { MailLauncher } from '../../components/mail/MailPanel';
import type { MailTarget } from '../../features/mail/types';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/useToast';
import {
  ArrowBackIcon,
  EditIcon,
  MailIcon,
  PhoneIcon,
  PlusIcon,
  TrashIcon,
  WhatsAppIcon,
} from '../../components/ui/Icons';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';

export function ContactDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { notify } = useToast();

  const contactQuery = useContactQuery(id);
  const companiesQuery = useCompaniesQuery();
  const dealsQuery = useDealsQuery();
  const activitiesQuery = useActivitiesQuery();
  const { isEnabled } = useTenantModules();
  const deleteContact = useDeleteContactMutation();

  const [deleteOpen, setDeleteOpen] = useState(false);

  if (contactQuery.isLoading) return <LoadingState />;
  if (contactQuery.isError) {
    if (isPermissionError(contactQuery.error)) return <NoPermissionState />;
    return (
      <ErrorState
        message={mapErrorToArabic(contactQuery.error)}
        onRetry={() => void contactQuery.refetch()}
      />
    );
  }
  if (!contactQuery.data) return <NoPermissionState />;

  const contact = contactQuery.data;
  const company = (companiesQuery.data ?? []).find((c) => c.id === contact.company_id);
  const contactDeals = (dealsQuery.data ?? []).filter((d) => d.contact_id === contact.id);
  const contactActivities = (activitiesQuery.data ?? []).filter((a) => a.contact_id === contact.id);
  const waUrl = toWhatsAppUrl(contact.whatsapp ?? contact.phone);
  const mailTarget: MailTarget = {
    recordName: contact.name,
    address: contact.email,
    addressEditable: false,
    returnPath: `/contacts/${contact.id}`,
    leadId: null,
    dealId: null,
    contactId: contact.id,
    companyId: contact.company_id,
  };

  async function handleDelete() {
    await deleteContact.mutateAsync(contact.id);
    notify(ar.common.toastDeleted);
    navigate('/contacts', { replace: true });
  }

  return (
    <section className="max-w-5xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/contacts"
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 shadow-2xs hover:bg-slate-50 hover:text-slate-900"
        >
          <ArrowBackIcon />
          <span>{ar.contacts.backToContacts}</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            onClick={() =>
              navigate(
                `/deals/new?contactId=${contact.id}${
                  contact.company_id ? `&companyId=${contact.company_id}` : ''
                }`
              )
            }
          >
            <PlusIcon />
            {ar.deals.addButton}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => navigate(`/contacts/${contact.id}/edit`)}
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

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 space-y-5">
          <div className="crm-card animate-card-rise rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-3.5 border-b border-slate-100 pb-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-base font-bold text-blue-600">
                {contact.name.slice(0, 1)}
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">{contact.name}</h2>
                <p className="text-xs text-slate-500">
                  {contact.job_title ?? ''}
                  {company ? (
                    <>
                      {contact.job_title ? ' • ' : ''}
                      <Link
                        to={`/companies/${company.id}`}
                        className="font-semibold text-blue-600 hover:underline"
                      >
                        {company.name}
                      </Link>
                    </>
                  ) : null}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {contact.phone ? (
                <a
                  href={`tel:${contact.phone}`}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-700"
                >
                  <PhoneIcon />
                  <span dir="ltr">{contact.phone}</span>
                </a>
              ) : null}
              {waUrl ? (
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-3 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                >
                  <WhatsAppIcon />
                  <span>{ar.common.whatsapp}</span>
                </a>
              ) : null}
              {contact.email ? (
                <a
                  href={`mailto:${contact.email}`}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  <MailIcon />
                  <span dir="ltr">{contact.email}</span>
                </a>
              ) : null}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs border-t border-slate-100 pt-4">
              <div>
                <p className="text-slate-400">{ar.contacts.cityLabel}</p>
                <p className="font-medium text-slate-800">{formatCityLabel(contact.city)}</p>
              </div>
              <div>
                <p className="text-slate-400">{ar.contacts.sourceLabel}</p>
                <p className="font-medium text-slate-800">{formatSourceLabel(contact.source)}</p>
              </div>
            </div>

            {contact.notes ? (
              <div className="border-t border-slate-100 pt-4 space-y-1">
                <p className="text-xs font-semibold text-slate-500">{ar.contacts.notesLabel}</p>
                <p className="text-xs leading-relaxed text-slate-700 whitespace-pre-wrap">
                  {contact.notes}
                </p>
              </div>
            ) : null}
          </div>

          <div className="crm-card animate-card-rise stagger-2 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">{ar.contacts.linkedDealsTitle}</h3>
            {contactDeals.length === 0 ? (
              <p className="py-4 text-xs text-slate-400">{ar.deals.empty}</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {contactDeals.map((d) => (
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
          </div>
        </div>

        <div className="crm-card animate-card-rise stagger-3 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              {ar.contacts.linkedActivitiesTitle}
            </h3>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => navigate(`/activities/new?contactId=${contact.id}`)}
            >
              <PlusIcon />
              {ar.leads.logActivityButton}
            </Button>
          </div>

          {contactActivities.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">{ar.activities.empty}</p>
          ) : (
            <div className="space-y-2.5">
              {contactActivities.map((act) => (
                <div
                  key={act.id}
                  className="rounded-lg border border-slate-200/80 bg-slate-50/60 p-3 space-y-1"
                >
                  <div className="flex justify-between text-[11px] text-slate-400">
                    <span className="text-blue-600 font-semibold">
                      {formatActivityKind(act.kind)}
                    </span>
                    <span>{formatCairoDateTime(act.due_at ?? act.created_at)}</span>
                  </div>
                  <p className="text-xs font-semibold text-slate-800">{act.subject}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        title={ar.contacts.deleteConfirmTitle}
        message={ar.contacts.deleteConfirmMessage}
        isPending={deleteContact.isPending}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteOpen(false)}
      />
    </section>
  );
}
