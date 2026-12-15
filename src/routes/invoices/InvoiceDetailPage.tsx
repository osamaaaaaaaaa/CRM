import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDate, formatCairoDateTime, formatMoneyEGP } from '../../lib/format';
import { fillTemplate } from '../../lib/template';
import { useInvoiceLinesQuery, useInvoiceQuery } from '../../features/invoices/queries';
import { useStagesQuery, useDealQuery } from '../../features/deals/queries';
import { useContactsQuery } from '../../features/contacts/queries';
import { useCompaniesQuery } from '../../features/companies/queries';
import { useActivitiesQuery } from '../../features/activities/queries';
import { buildDealSnapshot } from '../../features/ai/record';
import { useAutomationRunner } from '../../features/automation/useAutomation';
import {
  useDeleteInvoiceMutation,
  useUpdateInvoiceStatusMutation,
} from '../../features/invoices/mutations';
import { displayStatus, isEditable } from '../../features/invoices/status';
import { useContactQuery } from '../../features/contacts/queries';
import { useCompanyQuery } from '../../features/companies/queries';
import { resolveInvoiceContact } from '../../features/collections/contact';
import { buildEtaDocument, etaReadiness, type EtaMissingField } from '../../features/invoices/eta';
import { formatQuantity } from '../../features/invoices/totals';
import { InvoiceStatusBadge } from '../../components/ui/Badge';
import { WhatsAppLauncher } from '../../components/whatsapp/WhatsAppLauncher';
import type { WhatsAppTarget } from '../../features/whatsapp/types';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/useToast';
import {
  ArrowBackIcon,
  CheckIcon,
  CompaniesIcon,
  ContactsIcon,
  DealsIcon,
  EditIcon,
  PrintIcon,
  TrashIcon,
  WhatsAppIcon,
} from '../../components/ui/Icons';
import { PaymentReminderDialog } from '../../components/collections/PaymentReminderDialog';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';

export function InvoiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { notify } = useToast();

  const invoiceQuery = useInvoiceQuery(id);
  const linesQuery = useInvoiceLinesQuery(id);
  // Called unconditionally with the invoice's own deal id: a deal gives the AI
  // assist something to draft from, and nothing else on this page needs it.
  const dealQuery = useDealQuery(invoiceQuery.data?.deal_id ?? undefined);
  const stagesQuery = useStagesQuery();
  const contactsQuery = useContactsQuery();
  const companiesQuery = useCompaniesQuery();
  const activitiesQuery = useActivitiesQuery();
  const updateStatus = useUpdateInvoiceStatusMutation();
  const deleteInvoice = useDeleteInvoiceMutation();
  const { run: runAutomations } = useAutomationRunner();
  const contactQuery = useContactQuery(invoiceQuery.data?.contact_id ?? undefined);
  const companyQuery = useCompanyQuery(invoiceQuery.data?.company_id ?? undefined);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [reminderOpen, setReminderOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  if (invoiceQuery.isLoading || linesQuery.isLoading) return <LoadingState />;
  if (invoiceQuery.isError) {
    if (isPermissionError(invoiceQuery.error)) return <NoPermissionState />;
    return (
      <ErrorState
        message={mapErrorToArabic(invoiceQuery.error)}
        onRetry={() => void invoiceQuery.refetch()}
      />
    );
  }
  if (!invoiceQuery.data) return <NoPermissionState />;

  const invoice = invoiceQuery.data;
  const lines = linesQuery.data ?? [];
  const contact = (contactsQuery.data ?? []).find((c) => c.id === invoice.contact_id);
  const company = (companiesQuery.data ?? []).find((c) => c.id === invoice.company_id);
  const deal = dealQuery.data ?? null;
  const dealStage = (stagesQuery.data ?? []).find((s) => s.id === deal?.stage_id);
  const whatsappTarget: WhatsAppTarget = {
    kind: 'invoice',
    recordId: invoice.id,
    recordName: invoice.number,
    customerName: invoice.buyer_name || contact?.name || '',
    amountMinor: invoice.total_minor,
    invoiceNumber: invoice.number,
    dueDate: invoice.due_date,
    paid: invoice.status === 'paid',
    phones: [contact?.whatsapp, contact?.phone, company?.phone],
    leadId: null,
    dealId: invoice.deal_id,
    contactId: invoice.contact_id,
    companyId: invoice.company_id,
  };
  const status = displayStatus(invoice);
  const editable = isEditable(invoice);
  const readiness = etaReadiness(invoice, lines);
  const invoiceContact = resolveInvoiceContact(
    invoice,
    contactQuery.data ? [contactQuery.data] : [],
    companyQuery.data ? [companyQuery.data] : []
  );
  const missingLabels: Record<EtaMissingField, string> = ar.invoices.eta.fields;

  async function setStatus(next: 'draft' | 'sent' | 'paid') {
    setActionError(null);
    try {
      await updateStatus.mutateAsync({ id: invoice.id, status: next });
      notify(ar.invoices.toastStatus);
      // Marking an invoice sent can make it overdue on the spot, so the rules look again.
      void runAutomations();
    } catch (error) {
      setActionError(mapErrorToArabic(error));
    }
  }

  async function handleDelete() {
    setActionError(null);
    try {
      await deleteInvoice.mutateAsync(invoice.id);
      notify(ar.invoices.toastDeleted);
      navigate('/invoices', { replace: true });
    } catch (error) {
      setActionError(mapErrorToArabic(error));
      setDeleteOpen(false);
    }
  }

  async function copyEtaDocument() {
    try {
      await navigator.clipboard.writeText(
        JSON.stringify(buildEtaDocument(invoice, lines), null, 2)
      );
      notify(ar.invoices.eta.copied);
    } catch {
      notify(ar.invoices.eta.copyFailed);
    }
  }

  return (
    <section className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Link
          to="/invoices"
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 shadow-2xs hover:bg-slate-50 hover:text-slate-900"
        >
          <ArrowBackIcon />
          <span>{ar.invoices.backToInvoices}</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={`/invoices/${invoice.id}/print`}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 shadow-2xs hover:bg-slate-50"
          >
            <PrintIcon />
            {ar.invoices.printButton}
          </Link>
          {invoice.status === 'sent' ? (
            <Button variant="secondary" size="sm" onClick={() => setReminderOpen(true)}>
              <WhatsAppIcon />
              {ar.collections.remindButton}
            </Button>
          ) : null}
          {editable ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => navigate(`/invoices/${invoice.id}/edit`)}
            >
              <EditIcon />
              {ar.common.edit}
            </Button>
          ) : null}
          <Button variant="danger" size="sm" onClick={() => setDeleteOpen(true)}>
            <TrashIcon />
            {ar.common.delete}
          </Button>
          <WhatsAppLauncher
            target={whatsappTarget}
            aiRecord={deal ? buildDealSnapshot(deal, dealStage, activitiesQuery.data ?? []) : null}
          />
        </div>
      </div>

      {actionError ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
          {actionError}
        </div>
      ) : null}

      <div className="crm-card animate-card-rise space-y-4 rounded-xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900 tabular-nums">{invoice.number}</h2>
              <InvoiceStatusBadge status={status} />
            </div>
            <p className="text-xs text-slate-500">
              {ar.invoices.billTo}: {invoice.buyer_name || '—'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {invoice.status === 'draft' ? (
              <Button variant="secondary" size="sm" onClick={() => void setStatus('sent')}>
                <CheckIcon />
                {ar.invoices.markSent}
              </Button>
            ) : null}
            {invoice.status !== 'paid' ? (
              <Button size="sm" onClick={() => void setStatus('paid')}>
                <CheckIcon />
                {ar.invoices.markPaid}
              </Button>
            ) : (
              <Button variant="secondary" size="sm" onClick={() => void setStatus('sent')}>
                {ar.invoices.backToDraft}
              </Button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-slate-400">{ar.invoices.issueDateLabel}</p>
            <p className="font-semibold text-slate-800">{formatCairoDate(invoice.issue_date)}</p>
          </div>
          <div>
            <p className="text-slate-400">{ar.invoices.dueDateLabel}</p>
            <p
              className={`font-semibold ${status === 'overdue' ? 'text-rose-600' : 'text-slate-800'}`}
            >
              {invoice.due_date ? formatCairoDate(invoice.due_date) : '—'}
            </p>
          </div>
          <div>
            <p className="text-slate-400">{ar.invoices.buyerTaxLabel}</p>
            <p className="font-semibold text-slate-800 tabular-nums" dir="ltr">
              {invoice.buyer_tax_number ?? '—'}
            </p>
          </div>
          <div>
            <p className="text-slate-400">{ar.invoices.paidAtLabel}</p>
            <p className="font-semibold text-slate-800">
              {invoice.paid_at ? formatCairoDateTime(invoice.paid_at) : '—'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 text-[11px]">
          {invoice.company_id ? (
            <Link
              to={`/companies/${invoice.company_id}`}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 py-1 text-slate-600 hover:text-blue-600"
            >
              <CompaniesIcon className="h-3.5 w-3.5" />
              {ar.invoices.linkedCompany}
            </Link>
          ) : null}
          {invoice.contact_id ? (
            <Link
              to={`/contacts/${invoice.contact_id}`}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 py-1 text-slate-600 hover:text-blue-600"
            >
              <ContactsIcon className="h-3.5 w-3.5" />
              {ar.invoices.linkedContact}
            </Link>
          ) : null}
          {invoice.deal_id ? (
            <Link
              to={`/deals/${invoice.deal_id}`}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 py-1 text-slate-600 hover:text-blue-600"
            >
              <DealsIcon className="h-3.5 w-3.5" />
              {ar.invoices.linkedDeal}
            </Link>
          ) : null}
          {!editable ? (
            <span className="text-slate-400">{ar.invoices.editDisabledHint}</span>
          ) : null}
        </div>
      </div>

      <div className="crm-card animate-card-rise stagger-1 overflow-x-auto rounded-xl">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
            <tr>
              <th className="px-4 py-3 font-semibold text-start">
                {ar.invoices.print.tableDescription}
              </th>
              <th className="px-4 py-3 font-semibold text-start">
                {ar.invoices.print.tableQuantity}
              </th>
              <th className="px-4 py-3 font-semibold text-start">
                {ar.invoices.print.tableUnitPrice}
              </th>
              <th className="px-4 py-3 font-semibold text-start">
                {ar.invoices.print.tableLineTotal}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {lines.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-xs text-slate-400">
                  {ar.invoices.emptyLines}
                </td>
              </tr>
            ) : (
              lines.map((line) => (
                <tr key={line.id}>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-800">{line.description}</p>
                    {line.item_code ? (
                      <p className="text-[11px] text-slate-400 tabular-nums" dir="ltr">
                        {line.item_code}
                      </p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 tabular-nums">
                    {formatQuantity(line.quantity_milli)}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 tabular-nums">
                    {formatMoneyEGP(line.unit_price_minor)}
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold text-slate-900 tabular-nums">
                    {formatMoneyEGP(line.line_total_minor)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="crm-card animate-card-rise stagger-2 space-y-3 rounded-xl p-5">
          <h3 className="text-sm font-bold text-slate-900">{ar.invoices.totalsTitle}</h3>
          <dl className="space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">{ar.invoices.subtotalLabel}</dt>
              <dd className="font-semibold text-slate-800 tabular-nums">
                {formatMoneyEGP(invoice.subtotal_minor)}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">{ar.invoices.discountLabel}</dt>
              <dd className="font-semibold text-slate-800 tabular-nums">
                {formatMoneyEGP(invoice.discount_minor)}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">{ar.invoices.vatLabel}</dt>
              <dd className="font-semibold text-slate-800 tabular-nums">
                {formatMoneyEGP(invoice.vat_minor)}
              </dd>
            </div>
            <div className="flex items-center justify-between border-t border-slate-200 pt-2">
              <dt className="font-bold text-slate-900">{ar.invoices.totalLabel}</dt>
              <dd className="text-base font-bold text-blue-600 tabular-nums">
                {formatMoneyEGP(invoice.total_minor)}
              </dd>
            </div>
          </dl>
          {invoice.notes ? (
            <p className="whitespace-pre-wrap border-t border-slate-100 pt-3 text-xs text-slate-500">
              {invoice.notes}
            </p>
          ) : null}
        </div>

        <div className="crm-card animate-card-rise stagger-3 space-y-3 rounded-xl p-5">
          <div>
            <h3 className="text-sm font-bold text-slate-900">{ar.invoices.eta.title}</h3>
            <p className="mt-0.5 text-[11px] text-slate-500">{ar.invoices.eta.subtitle}</p>
          </div>

          {readiness.ready ? (
            <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs font-medium text-emerald-700">
              {ar.invoices.eta.ready}
            </p>
          ) : (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800">
              <p className="font-medium">
                {fillTemplate(ar.invoices.eta.notReady, { count: readiness.missing.length })}
              </p>
              <ul className="mt-1.5 list-disc space-y-0.5 ps-4">
                {readiness.missing.map((field) => (
                  <li key={field}>{missingLabels[field]}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-500">{ar.invoices.eta.statusLabel}</span>
            <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-slate-600">
              {ar.invoices.eta.statuses[
                invoice.eta_status as keyof typeof ar.invoices.eta.statuses
              ] ?? invoice.eta_status}
            </span>
          </div>

          <Button variant="secondary" size="sm" onClick={() => void copyEtaDocument()}>
            {ar.invoices.eta.copyButton}
          </Button>
          <p className="text-[11px] leading-relaxed text-slate-400">{ar.invoices.eta.manualNote}</p>
        </div>
      </div>

      {reminderOpen ? (
        <PaymentReminderDialog
          invoice={invoice}
          customerName={invoiceContact.name}
          phone={invoiceContact.phone}
          onClose={() => setReminderOpen(false)}
        />
      ) : null}

      <ConfirmDialog
        open={deleteOpen}
        title={ar.invoices.deleteConfirmTitle}
        message={ar.invoices.deleteConfirmMessage}
        isPending={deleteInvoice.isPending}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteOpen(false)}
      />
    </section>
  );
}
