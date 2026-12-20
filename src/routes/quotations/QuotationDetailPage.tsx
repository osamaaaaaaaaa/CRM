import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDate, formatCairoDateTime, formatMoneyEGP } from '../../lib/format';
import { useQuotationLinesQuery, useQuotationQuery } from '../../features/quotations/queries';
import { useDealsQuery } from '../../features/deals/queries';
import {
  useConvertQuotationMutation,
  useDeleteQuotationMutation,
  useUpdateQuotationMutation,
  useUpdateQuotationStatusMutation,
} from '../../features/quotations/mutations';
import {
  allowedStatusMoves,
  canConvert,
  displayStatus,
  isConverted,
  isEditable,
} from '../../features/quotations/status';
import { formatQuantity } from '../../features/invoices/totals';
import { QuotationStatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { useToast } from '../../components/ui/useToast';
import {
  ArrowBackIcon,
  CheckIcon,
  CompaniesIcon,
  ContactsIcon,
  ConvertToInvoiceIcon,
  DealsIcon,
  EditIcon,
  PrintIcon,
  TrashIcon,
} from '../../components/ui/Icons';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';

export function QuotationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { notify } = useToast();

  const quotationQuery = useQuotationQuery(id);
  const linesQuery = useQuotationLinesQuery(id);
  const dealsQuery = useDealsQuery();
  const updateStatus = useUpdateQuotationStatusMutation();
  const updateQuotation = useUpdateQuotationMutation();
  const convert = useConvertQuotationMutation();
  const deleteQuotation = useDeleteQuotationMutation();

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [convertOpen, setConvertOpen] = useState(false);
  const [dealDraft, setDealDraft] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  if (quotationQuery.isLoading || linesQuery.isLoading) return <LoadingState />;
  if (quotationQuery.isError) {
    if (isPermissionError(quotationQuery.error)) return <NoPermissionState />;
    return (
      <ErrorState
        message={mapErrorToArabic(quotationQuery.error)}
        onRetry={() => void quotationQuery.refetch()}
      />
    );
  }
  if (!quotationQuery.data) return <NoPermissionState />;

  const quotation = quotationQuery.data;
  const lines = linesQuery.data ?? [];
  /** The first ten lines; the print view carries the rest, so the totals stay on screen. */
  const PREVIEW_LINES = 10;
  const shownLines = lines.slice(0, PREVIEW_LINES);
  const status = displayStatus(quotation);
  const editable = isEditable(quotation);
  const convertible = canConvert(quotation);
  const converted = isConverted(quotation);
  const moves = allowedStatusMoves(quotation);

  const moveLabels: Record<'draft' | 'sent' | 'accepted' | 'rejected', string> = {
    draft: ar.quotations.backToDraft,
    sent: ar.quotations.markSent,
    accepted: ar.quotations.markAccepted,
    rejected: ar.quotations.markRejected,
  };

  async function setStatus(next: 'draft' | 'sent' | 'accepted' | 'rejected') {
    setActionError(null);
    try {
      await updateStatus.mutateAsync({ id: quotation.id, status: next });
      notify(ar.quotations.toastStatus);
    } catch (error) {
      setActionError(mapErrorToArabic(error, 'save'));
    }
  }

  async function handleConvert() {
    setActionError(null);
    try {
      const invoiceId = await convert.mutateAsync(quotation.id);
      setConvertOpen(false);
      notify(ar.quotations.toastConverted);
      navigate(`/invoices/${invoiceId}`);
    } catch (error) {
      setConvertOpen(false);
      setActionError(mapErrorToArabic(error, 'save'));
    }
  }

  /**
   * An old quotation written before the deal was required still has no deal. Linking one here
   * is what makes it convertible, so the screen offers it instead of a dead button.
   */
  async function handleLinkDeal() {
    setActionError(null);
    if (!dealDraft) {
      setActionError(ar.quotations.errorDealRequired);
      return;
    }
    try {
      await updateQuotation.mutateAsync({
        id: quotation.id,
        input: {
          buyer_name: quotation.buyer_name,
          buyer_tax_number: quotation.buyer_tax_number,
          buyer_address: quotation.buyer_address,
          seller_name: quotation.seller_name,
          seller_tax_number: quotation.seller_tax_number,
          seller_address: quotation.seller_address,
          company_id: quotation.company_id,
          contact_id: quotation.contact_id,
          deal_id: dealDraft,
          issue_date: quotation.issue_date,
          valid_until: quotation.valid_until,
          discount_minor: quotation.discount_minor,
          vat_rate_bp: quotation.vat_rate_bp,
          notes: quotation.notes,
          lines: lines.map((line) => ({
            description: line.description,
            item_code: line.item_code,
            quantity_milli: line.quantity_milli,
            unit_price_minor: line.unit_price_minor,
          })),
        },
      });
      notify(ar.quotations.toastDealLinked);
    } catch (error) {
      setActionError(mapErrorToArabic(error, 'save'));
    }
  }

  async function handleDelete() {
    setActionError(null);
    try {
      await deleteQuotation.mutateAsync(quotation.id);
      notify(ar.quotations.toastDeleted);
      navigate('/quotations', { replace: true });
    } catch (error) {
      setActionError(mapErrorToArabic(error, 'save'));
      setDeleteOpen(false);
    }
  }

  return (
    <section className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/quotations"
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 shadow-2xs hover:bg-slate-50 hover:text-slate-900"
        >
          <ArrowBackIcon />
          <span>{ar.quotations.backToQuotations}</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={`/quotations/${quotation.id}/print`}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 shadow-2xs hover:bg-slate-50"
          >
            <PrintIcon />
            {ar.quotations.printButton}
          </Link>
          {editable ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => navigate(`/quotations/${quotation.id}/edit`)}
            >
              <EditIcon />
              {ar.common.edit}
            </Button>
          ) : null}
          <Button
            variant="danger"
            size="sm"
            disabled={converted}
            title={converted ? ar.quotations.deleteBlockedHint : undefined}
            onClick={() => setDeleteOpen(true)}
          >
            <TrashIcon />
            {ar.common.delete}
          </Button>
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
              <h2 className="text-lg font-bold text-slate-900 tabular-nums">{quotation.number}</h2>
              <QuotationStatusBadge status={status} />
            </div>
            <p className="text-xs text-slate-500">
              {ar.quotations.billTo}: {quotation.buyer_name || '—'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {moves.map((move) => (
              <Button
                key={move}
                variant={move === 'accepted' ? 'primary' : 'secondary'}
                size="sm"
                disabled={updateStatus.isPending}
                onClick={() => void setStatus(move)}
              >
                <CheckIcon />
                {moveLabels[move]}
              </Button>
            ))}
            {convertible ? (
              <Button
                size="sm"
                disabled={quotation.deal_id === null || lines.length === 0}
                title={
                  quotation.deal_id === null
                    ? ar.quotations.convertNeedsDealHint
                    : lines.length === 0
                      ? ar.quotations.convertNeedsLinesHint
                      : undefined
                }
                onClick={() => setConvertOpen(true)}
              >
                <ConvertToInvoiceIcon />
                {ar.quotations.convertButton}
              </Button>
            ) : null}
            {converted ? (
              <Link
                to={`/invoices/${quotation.invoice_id}`}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
              >
                <ConvertToInvoiceIcon />
                {ar.quotations.openInvoice}
              </Link>
            ) : null}
          </div>
        </div>

        {!converted && quotation.deal_id === null ? (
          <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5">
            <p className="text-xs text-amber-800">{ar.quotations.convertNeedsDealHint}</p>
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-[220px] flex-1">
                <SearchableSelect
                  label={ar.quotations.linkDealTitle}
                  value={dealDraft}
                  onChange={setDealDraft}
                  options={(dealsQuery.data ?? []).map((deal) => ({
                    value: deal.id,
                    label: deal.title,
                  }))}
                  size="sm"
                />
              </div>
              <Button
                size="sm"
                variant="secondary"
                disabled={updateQuotation.isPending}
                onClick={() => void handleLinkDeal()}
              >
                {ar.quotations.linkDealButton}
              </Button>
            </div>
          </div>
        ) : null}

        {!converted && quotation.deal_id !== null && quotation.status !== 'rejected' ? (
          <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-800">
            {ar.quotations.convertNeedsAcceptHint}
          </p>
        ) : null}

        {converted ? (
          <p className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-600">
            {ar.quotations.convertedHint}
          </p>
        ) : null}

        <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-slate-400">{ar.quotations.issueDateLabel}</p>
            <p className="font-semibold text-slate-800">{formatCairoDate(quotation.issue_date)}</p>
          </div>
          <div>
            <p className="text-slate-400">{ar.quotations.validUntilLabel}</p>
            <p
              className={`font-semibold ${
                status === 'expired' ? 'text-amber-600' : 'text-slate-800'
              }`}
            >
              {quotation.valid_until ? formatCairoDate(quotation.valid_until) : '—'}
            </p>
          </div>
          <div>
            <p className="text-slate-400">{ar.quotations.buyerTaxLabel}</p>
            <p className="font-semibold text-slate-800 tabular-nums" dir="ltr">
              {quotation.buyer_tax_number ?? '—'}
            </p>
          </div>
          <div>
            <p className="text-slate-400">{ar.quotations.acceptedAtLabel}</p>
            <p className="font-semibold text-slate-800">
              {quotation.accepted_at ? formatCairoDateTime(quotation.accepted_at) : '—'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 text-[11px]">
          {quotation.company_id ? (
            <Link
              to={`/companies/${quotation.company_id}`}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 py-1 text-slate-600 hover:text-blue-600"
            >
              <CompaniesIcon className="h-3.5 w-3.5" />
              {ar.quotations.linkedCompany}
            </Link>
          ) : null}
          {quotation.contact_id ? (
            <Link
              to={`/contacts/${quotation.contact_id}`}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 py-1 text-slate-600 hover:text-blue-600"
            >
              <ContactsIcon className="h-3.5 w-3.5" />
              {ar.quotations.linkedContact}
            </Link>
          ) : null}
          {quotation.deal_id ? (
            <Link
              to={`/deals/${quotation.deal_id}`}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 py-1 text-slate-600 hover:text-blue-600"
            >
              <DealsIcon className="h-3.5 w-3.5" />
              {ar.quotations.linkedDeal}
            </Link>
          ) : null}
          {!editable ? (
            <span className="text-slate-400">{ar.quotations.editDisabledHint}</span>
          ) : null}
        </div>
      </div>

      <div className="crm-card animate-card-rise stagger-1 overflow-x-auto rounded-xl">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
            <tr>
              <th className="px-4 py-3 font-semibold text-start">
                {ar.quotations.print.tableDescription}
              </th>
              <th className="px-4 py-3 font-semibold text-start">
                {ar.quotations.print.tableQuantity}
              </th>
              <th className="px-4 py-3 font-semibold text-start">
                {ar.quotations.print.tableUnitPrice}
              </th>
              <th className="px-4 py-3 font-semibold text-start">
                {ar.quotations.print.tableLineTotal}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {lines.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-xs text-slate-400">
                  {ar.quotations.emptyLines}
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
              {fillTemplate(ar.list.previewHidden, { count: lines.length - PREVIEW_LINES })}
            </p>
            <Link
              to={`/quotations/${quotation.id}/print`}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
            >
              {ar.list.showAll}
            </Link>
          </div>
        ) : null}
      </div>

      <div className="crm-card animate-card-rise stagger-2 space-y-3 rounded-xl p-5">
        <h3 className="text-sm font-bold text-slate-900">{ar.quotations.totalsTitle}</h3>
        <dl className="space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <dt className="text-slate-500">{ar.quotations.subtotalLabel}</dt>
            <dd className="font-semibold text-slate-800 tabular-nums">
              {formatMoneyEGP(quotation.subtotal_minor)}
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-slate-500">{ar.quotations.discountLabel}</dt>
            <dd className="font-semibold text-slate-800 tabular-nums">
              {formatMoneyEGP(quotation.discount_minor)}
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-slate-500">{ar.quotations.vatLabel}</dt>
            <dd className="font-semibold text-slate-800 tabular-nums">
              {formatMoneyEGP(quotation.vat_minor)}
            </dd>
          </div>
          <div className="flex items-center justify-between border-t border-slate-200 pt-2">
            <dt className="font-bold text-slate-900">{ar.quotations.totalLabel}</dt>
            <dd className="text-base font-bold text-blue-600 tabular-nums">
              {formatMoneyEGP(quotation.total_minor)}
            </dd>
          </div>
        </dl>
        {quotation.notes ? (
          <p className="whitespace-pre-wrap border-t border-slate-100 pt-3 text-xs text-slate-500">
            {quotation.notes}
          </p>
        ) : null}
      </div>

      <ConfirmDialog
        open={convertOpen}
        title={ar.quotations.convertConfirmTitle}
        message={ar.quotations.convertConfirmMessage}
        confirmLabel={ar.quotations.convertButton}
        isPending={convert.isPending}
        onConfirm={() => void handleConvert()}
        onCancel={() => setConvertOpen(false)}
      />

      <ConfirmDialog
        open={deleteOpen}
        title={ar.quotations.deleteConfirmTitle}
        message={ar.quotations.deleteConfirmMessage}
        isPending={deleteQuotation.isPending}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteOpen(false)}
      />
    </section>
  );
}
