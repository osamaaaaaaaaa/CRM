import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { t } from '../../i18n';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDate, formatCairoDateTime, formatMoneyEGP } from '../../lib/format';
import { fillTemplate } from '../../lib/template';
import { useInvoiceLinesQuery, useInvoiceQuery } from '../../features/invoices/queries';
import { useStagesQuery, useDealQuery } from '../../features/deals/queries';
import { useQuotationQuery } from '../../features/quotations/queries';
import { useContactsQuery } from '../../features/contacts/queries';
import { useCompaniesQuery } from '../../features/companies/queries';
import { useActivitiesQuery } from '../../features/activities/queries';
import { useTeamQuery } from '../../features/team/queries';
import { nameIndex } from '../../features/team/names';
import { buildDealSnapshot } from '../../features/ai/record';
import { useAutomationRunner } from '../../features/automation/useAutomation';
import { useDeletePaymentMutation } from '../../features/payments/mutations';
import { useInvoicePaymentsForInvoiceQuery } from '../../features/payments/queries';
import { invoiceBalance, paidByInvoice, paymentsForInvoice } from '../../features/payments/state';
import { useUpdateInvoiceStatusMutation } from '../../features/invoices/mutations';
import {
  canBackToDraft,
  canRecordPayment,
  canSend,
  canVoid,
  displayStatus,
  isEditable,
  isVoid,
} from '../../features/invoices/status';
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
  QuotationsIcon,
  TrashIcon,
  WhatsAppIcon,
} from '../../components/ui/Icons';
import { PaymentReminderDialog } from '../../components/collections/PaymentReminderDialog';
import { PaymentDialog } from '../../components/invoices/PaymentDialog';
import { VoidInvoiceDialog } from '../../components/invoices/VoidInvoiceDialog';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';

export function InvoiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { notify } = useToast();

  const invoiceQuery = useInvoiceQuery(id);
  const linesQuery = useInvoiceLinesQuery(id);
  const paymentsQuery = useInvoicePaymentsForInvoiceQuery(id);
  const teamQuery = useTeamQuery();
  // Called unconditionally with the invoice's own deal id: a deal gives the AI
  // assist something to draft from, and nothing else on this page needs it.
  const dealQuery = useDealQuery(invoiceQuery.data?.deal_id ?? undefined);
  const quotationQuery = useQuotationQuery(invoiceQuery.data?.quotation_id ?? undefined);
  const stagesQuery = useStagesQuery();
  const contactsQuery = useContactsQuery();
  const companiesQuery = useCompaniesQuery();
  const activitiesQuery = useActivitiesQuery();
  const updateStatus = useUpdateInvoiceStatusMutation();
  const deletePayment = useDeletePaymentMutation();
  const { run: runAutomations } = useAutomationRunner();
  const contactQuery = useContactQuery(invoiceQuery.data?.contact_id ?? undefined);
  const companyQuery = useCompanyQuery(invoiceQuery.data?.company_id ?? undefined);

  const [voidOpen, setVoidOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [reminderOpen, setReminderOpen] = useState(false);
  const [deletePaymentId, setDeletePaymentId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const payments = useMemo(() => paymentsQuery.data ?? [], [paymentsQuery.data]);
  const totals = useMemo(() => paidByInvoice(payments), [payments]);
  const whoRecorded = useMemo(() => nameIndex(teamQuery.data ?? []), [teamQuery.data]);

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
  /**
   * A document's lines are bounded here: the page draws the first ten and links to the print
   * view for the rest, so a hundred-line invoice cannot push the totals off the screen.
   */
  const PREVIEW_LINES = 10;
  const shownLines = lines.slice(0, PREVIEW_LINES);
  const contact = (contactsQuery.data ?? []).find((c) => c.id === invoice.contact_id);
  const company = (companiesQuery.data ?? []).find((c) => c.id === invoice.company_id);
  const deal = dealQuery.data ?? null;
  const dealStage = (stagesQuery.data ?? []).find((s) => s.id === deal?.stage_id);
  const quotation = quotationQuery.data ?? null;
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
  const balance = invoiceBalance(invoice, totals);
  const ledger = paymentsForInvoice(payments, invoice.id);
  const readiness = etaReadiness(invoice, lines);
  const invoiceContact = resolveInvoiceContact(
    invoice,
    contactQuery.data ? [contactQuery.data] : [],
    companyQuery.data ? [companyQuery.data] : []
  );
  const missingLabels: Record<EtaMissingField, string> = t.invoices.eta.fields;

  async function setStatus(next: 'draft' | 'sent') {
    setActionError(null);
    try {
      await updateStatus.mutateAsync({ id: invoice.id, status: next });
      // The outcome, in the words the owner would use: not "the status changed".
      notify(next === 'sent' ? t.invoices.toastIssued : t.invoices.toastBackToDraft);
      // Marking an invoice sent can make it overdue on the spot, so the rules look again.
      void runAutomations();
    } catch (error) {
      setActionError(mapErrorToArabic(error, 'save'));
    }
  }

  /**
   * A draft takes no money: the database refuses a receipt on it, and until now the screen
   * simply hid the button and left the reader to guess why. One action issues the invoice and
   * opens the receipt, so cash a customer paid against a draft can be recorded here.
   */
  async function issueAndCollect() {
    setActionError(null);
    try {
      await updateStatus.mutateAsync({ id: invoice.id, status: 'sent' });
      notify(t.invoices.toastIssuedForPayment);
      setPaymentOpen(true);
      // An issued invoice can be overdue on the spot, so the rules look again.
      void runAutomations();
    } catch (error) {
      setActionError(mapErrorToArabic(error, 'save'));
    }
  }

  async function removePayment() {
    if (!deletePaymentId) return;
    setActionError(null);
    try {
      await deletePayment.mutateAsync({ id: deletePaymentId, invoiceId: invoice.id });
      notify(t.invoices.deletePayment.toast);
    } catch (error) {
      setActionError(mapErrorToArabic(error, 'save'));
    } finally {
      setDeletePaymentId(null);
    }
  }

  async function copyEtaDocument() {
    try {
      await navigator.clipboard.writeText(
        JSON.stringify(buildEtaDocument(invoice, lines), null, 2)
      );
      notify(t.invoices.eta.copied);
    } catch {
      notify(t.invoices.eta.copyFailed);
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
          <span>{t.invoices.backToInvoices}</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={`/invoices/${invoice.id}/print`}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 shadow-2xs hover:bg-slate-50"
          >
            <PrintIcon />
            {t.invoices.printButton}
          </Link>
          {invoice.status === 'sent' || invoice.status === 'partially_paid' ? (
            <Button variant="secondary" size="sm" onClick={() => setReminderOpen(true)}>
              <WhatsAppIcon />
              {t.collections.remindButton}
            </Button>
          ) : null}
          {editable ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => navigate(`/invoices/${invoice.id}/edit`)}
            >
              <EditIcon />
              {t.common.edit}
            </Button>
          ) : null}
          {canVoid(invoice) ? (
            <Button variant="danger" size="sm" onClick={() => setVoidOpen(true)}>
              <TrashIcon />
              {t.invoices.voidButton}
            </Button>
          ) : null}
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

      {isVoid(invoice) ? (
        <div className="rounded-lg border border-slate-300 bg-slate-100 p-3 text-xs text-slate-700">
          <p className="font-semibold">
            {fillTemplate(t.invoices.voidedBanner, { reason: invoice.void_reason ?? '' })}
          </p>
          {invoice.voided_at ? (
            <p className="mt-0.5 text-slate-500">
              {t.invoices.voidedAtLabel}: {formatCairoDateTime(invoice.voided_at)}
            </p>
          ) : null}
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
              {t.invoices.billTo}: {invoice.buyer_name || '—'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canRecordPayment(invoice) ? (
              <Button size="sm" onClick={() => setPaymentOpen(true)}>
                <CheckIcon />
                {t.invoices.recordPaymentButton}
              </Button>
            ) : null}
            {canSend(invoice) ? (
              <>
                <Button size="sm" onClick={() => void issueAndCollect()}>
                  <CheckIcon />
                  {t.invoices.issueAndCollectButton}
                </Button>
                <Button variant="secondary" size="sm" onClick={() => void setStatus('sent')}>
                  {t.invoices.markSent}
                </Button>
              </>
            ) : null}
            {canBackToDraft(invoice) ? (
              <Button variant="secondary" size="sm" onClick={() => void setStatus('draft')}>
                {t.invoices.backToDraft}
              </Button>
            ) : null}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-slate-400">{t.invoices.issueDateLabel}</p>
            <p className="font-semibold text-slate-800">{formatCairoDate(invoice.issue_date)}</p>
          </div>
          <div>
            <p className="text-slate-400">{t.invoices.dueDateLabel}</p>
            <p
              className={`font-semibold ${status === 'overdue' ? 'text-rose-600' : 'text-slate-800'}`}
            >
              {invoice.due_date ? formatCairoDate(invoice.due_date) : '—'}
            </p>
          </div>
          <div>
            <p className="text-slate-400">{t.invoices.buyerTaxLabel}</p>
            <p className="font-semibold text-slate-800 tabular-nums" dir="ltr">
              {invoice.buyer_tax_number ?? '—'}
            </p>
          </div>
          <div>
            <p className="text-slate-400">{t.invoices.paidAtLabel}</p>
            <p className="font-semibold text-slate-800">
              {invoice.paid_at ? formatCairoDate(invoice.paid_at) : '—'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 text-[11px]">
          {quotation ? (
            <Link
              to={`/quotations/${quotation.id}`}
              className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-2 py-1 font-medium text-blue-700 hover:bg-blue-100"
            >
              <QuotationsIcon className="h-3.5 w-3.5" />
              {t.invoices.linkedQuotation}: <span dir="ltr">{quotation.number}</span>
            </Link>
          ) : null}
          {invoice.deal_id ? (
            <Link
              to={`/deals/${invoice.deal_id}`}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 py-1 text-slate-600 hover:text-blue-600"
            >
              <DealsIcon className="h-3.5 w-3.5" />
              {t.invoices.linkedDeal}
            </Link>
          ) : null}
          {invoice.company_id ? (
            <Link
              to={`/companies/${invoice.company_id}`}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 py-1 text-slate-600 hover:text-blue-600"
            >
              <CompaniesIcon className="h-3.5 w-3.5" />
              {t.invoices.linkedCompany}
            </Link>
          ) : null}
          {invoice.contact_id ? (
            <Link
              to={`/contacts/${invoice.contact_id}`}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 py-1 text-slate-600 hover:text-blue-600"
            >
              <ContactsIcon className="h-3.5 w-3.5" />
              {t.invoices.linkedContact}
            </Link>
          ) : null}
          {!editable && !isVoid(invoice) ? (
            <span className="text-slate-400">{t.invoices.editDisabledHint}</span>
          ) : null}
        </div>
      </div>

      <div className="crm-card animate-card-rise stagger-1 overflow-x-auto rounded-xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5">
          <p className="text-xs font-semibold text-slate-700">{t.invoices.sectionLines}</p>
          <p className="text-[11px] text-slate-500 tabular-nums">
            {fillTemplate(t.list.recordCount, { count: lines.length })}
          </p>
        </div>
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
            <tr>
              <th className="px-4 py-3 font-semibold text-start">
                {t.invoices.print.tableDescription}
              </th>
              <th className="px-4 py-3 font-semibold text-start">
                {t.invoices.print.tableQuantity}
              </th>
              <th className="px-4 py-3 font-semibold text-start">
                {t.invoices.print.tableUnitPrice}
              </th>
              <th className="px-4 py-3 font-semibold text-start">
                {t.invoices.print.tableLineTotal}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {lines.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-xs text-slate-400">
                  {t.invoices.emptyLines}
                </td>
              </tr>
            ) : (
              shownLines.map((line) => (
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
        {lines.length > PREVIEW_LINES ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4 py-2.5">
            <p className="text-[11px] text-slate-500">
              {fillTemplate(t.list.previewHidden, { count: lines.length - PREVIEW_LINES })}
            </p>
            <Link
              to={`/invoices/${invoice.id}/print`}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
            >
              {t.list.showAll}
            </Link>
          </div>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="crm-card animate-card-rise stagger-2 space-y-3 rounded-xl p-5">
          <h3 className="text-sm font-bold text-slate-900">{t.invoices.totalsTitle}</h3>
          <dl className="space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">{t.invoices.subtotalLabel}</dt>
              <dd className="font-semibold text-slate-800 tabular-nums">
                {formatMoneyEGP(invoice.subtotal_minor)}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">{t.invoices.discountLabel}</dt>
              <dd className="font-semibold text-slate-800 tabular-nums">
                {formatMoneyEGP(invoice.discount_minor)}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">
                {invoice.vat_rate_bp > 0
                  ? fillTemplate(t.invoices.vatLabelRated, {
                      rate: invoice.vat_rate_bp / 100,
                    })
                  : t.invoices.vatNone}
              </dt>
              <dd className="font-semibold text-slate-800 tabular-nums">
                {formatMoneyEGP(invoice.vat_minor)}
              </dd>
            </div>
            <div className="flex items-center justify-between border-t border-slate-200 pt-2">
              <dt className="font-bold text-slate-900">{t.invoices.totalLabel}</dt>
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
            <h3 className="text-sm font-bold text-slate-900">{t.invoices.eta.title}</h3>
            <p className="mt-0.5 text-[11px] text-slate-500">{t.invoices.eta.subtitle}</p>
          </div>

          {readiness.ready ? (
            <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs font-medium text-emerald-700">
              {t.invoices.eta.ready}
            </p>
          ) : (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800">
              <p className="font-medium">
                {fillTemplate(t.invoices.eta.notReady, { count: readiness.missing.length })}
              </p>
              <ul className="mt-1.5 list-disc space-y-0.5 ps-4">
                {readiness.missing.map((field) => (
                  <li key={field}>{missingLabels[field]}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-500">{t.invoices.eta.statusLabel}</span>
            <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-slate-600">
              {t.invoices.eta.statuses[
                invoice.eta_status as keyof typeof t.invoices.eta.statuses
              ] ?? invoice.eta_status}
            </span>
          </div>

          <Button variant="secondary" size="sm" onClick={() => void copyEtaDocument()}>
            {t.invoices.eta.copyButton}
          </Button>
          <p className="text-[11px] leading-relaxed text-slate-400">{t.invoices.eta.manualNote}</p>
        </div>
      </div>

      <div className="crm-card animate-card-rise stagger-3 space-y-4 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">{t.invoices.balanceTitle}</h3>
            {quotation ? (
              <p className="mt-0.5 text-[11px] text-slate-500">
                {fillTemplate(t.invoices.convertedFrom, { number: quotation.number })}
              </p>
            ) : null}
          </div>
          {isEditable(invoice) ? (
            <p className="max-w-sm text-[11px] leading-relaxed text-slate-500">
              {t.invoices.draftPaymentHint}
            </p>
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
            <p className="text-[11px] text-slate-500">{t.invoices.totalLabel}</p>
            <p className="mt-1 text-sm font-bold text-slate-900 tabular-nums">
              {formatMoneyEGP(invoice.total_minor)}
            </p>
          </div>
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3">
            <p className="text-[11px] text-emerald-700">{t.invoices.paidLabel}</p>
            <p className="mt-1 text-sm font-bold text-emerald-800 tabular-nums">
              {formatMoneyEGP(balance.paidMinor)}
            </p>
          </div>
          <div
            className={`rounded-lg border p-3 ${
              balance.settled
                ? 'border-emerald-200 bg-emerald-50/60'
                : 'border-amber-200 bg-amber-50/60'
            }`}
          >
            <p className="text-[11px] text-slate-600">{t.invoices.remainingLabel}</p>
            <p
              className={`mt-1 text-sm font-bold tabular-nums ${
                balance.settled ? 'text-emerald-800' : 'text-amber-800'
              }`}
            >
              {formatMoneyEGP(balance.remainingMinor)}
            </p>
          </div>
        </div>

        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              balance.settled ? 'bg-emerald-500' : 'bg-blue-500'
            }`}
            style={{ width: `${balance.percentPaid}%` }}
          />
        </div>

        <div className="space-y-2">
          <h4 className="text-xs font-bold text-slate-700">{t.invoices.paymentsTitle}</h4>
          {ledger.length === 0 ? (
            <p className="text-xs text-slate-400">{t.invoices.paymentsEmpty}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b border-slate-200 text-[11px] text-slate-500">
                  <tr>
                    <th className="px-2 py-2 font-semibold text-start">
                      {t.invoices.paymentsColumns.date}
                    </th>
                    <th className="px-2 py-2 font-semibold text-start">
                      {t.invoices.paymentsColumns.amount}
                    </th>
                    <th className="px-2 py-2 font-semibold text-start">
                      {t.invoices.paymentsColumns.method}
                    </th>
                    <th className="hidden px-2 py-2 font-semibold text-start sm:table-cell">
                      {t.invoices.paymentsColumns.reference}
                    </th>
                    <th className="hidden px-2 py-2 font-semibold text-start sm:table-cell">
                      {t.invoices.paymentsColumns.recordedBy}
                    </th>
                    <th className="px-2 py-2 font-semibold text-end">{t.common.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ledger.map((payment) => (
                    <tr key={payment.id}>
                      <td className="px-2 py-2 text-slate-600">
                        {formatCairoDate(payment.paid_on)}
                      </td>
                      <td className="px-2 py-2 font-semibold text-slate-900 tabular-nums">
                        {formatMoneyEGP(payment.amount_minor)}
                      </td>
                      <td className="px-2 py-2 text-slate-600">
                        {t.invoices.paymentMethods[
                          payment.method as keyof typeof t.invoices.paymentMethods
                        ] ?? payment.method}
                      </td>
                      <td className="hidden px-2 py-2 text-slate-500 sm:table-cell">
                        {payment.reference ?? '—'}
                      </td>
                      <td className="hidden px-2 py-2 text-slate-500 sm:table-cell">
                        {whoRecorded.get(payment.recorded_by) ?? '—'}
                      </td>
                      <td className="px-2 py-2 text-end">
                        <button
                          type="button"
                          onClick={() => setDeletePaymentId(payment.id)}
                          title={t.invoices.deletePayment.title}
                          aria-label={t.invoices.deletePayment.title}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-400 hover:border-rose-300 hover:text-rose-600"
                        >
                          <TrashIcon />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {paymentNote(balance.settled)}
        </div>
      </div>

      {paymentOpen ? (
        <PaymentDialog
          invoice={invoice}
          remainingMinor={balance.remainingMinor}
          onClose={() => setPaymentOpen(false)}
        />
      ) : null}

      {voidOpen ? <VoidInvoiceDialog invoice={invoice} onClose={() => setVoidOpen(false)} /> : null}

      {reminderOpen ? (
        <PaymentReminderDialog
          invoice={invoice}
          customerName={invoiceContact.name}
          phone={invoiceContact.phone}
          onClose={() => setReminderOpen(false)}
        />
      ) : null}

      <ConfirmDialog
        open={deletePaymentId !== null}
        title={t.invoices.deletePayment.title}
        message={t.invoices.deletePayment.message}
        confirmLabel={t.invoices.deletePayment.confirm}
        isPending={deletePayment.isPending}
        onConfirm={() => void removePayment()}
        onCancel={() => setDeletePaymentId(null)}
      />
    </section>
  );
}

/** A settled invoice says so once, quietly, instead of offering another receipt. */
function paymentNote(settled: boolean) {
  if (!settled) return null;
  return (
    <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-[11px] font-medium text-emerald-700">
      {t.invoices.settledBadge}
    </p>
  );
}
