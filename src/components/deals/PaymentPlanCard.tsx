import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDate, formatMoneyEGP } from '../../lib/format';
import { fillTemplate } from '../../lib/template';
import { useToast } from '../ui/useToast';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { EditIcon, InvoicesIcon, PlusIcon, TrashIcon } from '../ui/Icons';
import { ErrorState, LoadingState, NoPermissionState } from '../ui/StateView';
import { displayStatus } from '../../features/invoices/status';
import type { Invoice } from '../../features/invoices/types';
import {
  useDeletePaymentPlanMutation,
  useIssueInstallmentInvoicesMutation,
} from '../../features/paymentPlans/mutations';
import {
  useDealInvoicesQuery,
  useInstallmentsQuery,
  usePaymentPlanQuery,
} from '../../features/paymentPlans/queries';
import { rowTotalMinor, summarisePlan, vatMinor } from '../../features/paymentPlans/schedule';
import type { Installment, PaymentPlan } from '../../features/paymentPlans/types';

/** Far enough to reach every installment a plan may hold: 600 months is 50 years. */
const ALL_HORIZON_DAYS = 36_500;

function statusLabel(invoice: Invoice | undefined): string {
  if (!invoice) return ar.paymentPlans.noInvoice;
  return ar.invoices.statuses[displayStatus(invoice)];
}

function rowName(row: Installment, totalInstallments: number): string {
  if (row.kind === 'down_payment') return ar.paymentPlans.rowLabelDown;
  return fillTemplate(ar.paymentPlans.rowLabel, { n: row.seq, count: totalInstallments });
}

export function PaymentPlanCard({ dealId }: { dealId: string }) {
  const navigate = useNavigate();
  const { notify } = useToast();

  const planQuery = usePaymentPlanQuery(dealId);
  const installmentsQuery = useInstallmentsQuery(planQuery.data?.id);
  const invoicesQuery = useDealInvoicesQuery(dealId);

  const issueMutation = useIssueInstallmentInvoicesMutation(dealId);
  const deleteMutation = useDeletePaymentPlanMutation(dealId);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const plan: PaymentPlan | null = planQuery.data ?? null;

  if (planQuery.isLoading) {
    return (
      <section className="crm-card rounded-xl p-5">
        <LoadingState />
      </section>
    );
  }

  if (planQuery.isError) {
    if (isPermissionError(planQuery.error)) {
      return (
        <section className="crm-card rounded-xl p-5">
          <NoPermissionState />
        </section>
      );
    }
    return (
      <section className="crm-card rounded-xl p-5">
        <ErrorState
          message={mapErrorToArabic(planQuery.error)}
          onRetry={() => void planQuery.refetch()}
        />
      </section>
    );
  }

  if (!plan) {
    return (
      <section className="crm-card animate-card-rise rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900">{ar.paymentPlans.title}</h3>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => navigate(`/deals/${dealId}/payment-plan`)}
          >
            <PlusIcon />
            {ar.paymentPlans.createButton}
          </Button>
        </div>
        <p className="text-xs leading-relaxed text-slate-500">{ar.paymentPlans.empty}</p>
      </section>
    );
  }

  const planId = plan.id;
  const installments = installmentsQuery.data ?? [];
  const invoices = invoicesQuery.data ?? [];
  const summary = summarisePlan(installments, invoices, plan.vat_rate_bp);
  const invoiceById = new Map(invoices.map((invoice) => [invoice.id, invoice]));
  const totalInstallments = summary.installmentCount;
  const hasVat = plan.vat_rate_bp > 0;
  const draftCount = invoices.filter((invoice) => invoice.status === 'draft').length;

  async function issue(horizonDays: number) {
    setActionError(null);
    try {
      const count = await issueMutation.mutateAsync({ planId, horizonDays });
      notify(
        count > 0
          ? fillTemplate(ar.paymentPlans.toastIssued, { count })
          : ar.paymentPlans.toastIssuedNone
      );
    } catch (error) {
      setActionError(mapErrorToArabic(error, 'save'));
    }
  }

  async function handleDelete() {
    setActionError(null);
    try {
      await deleteMutation.mutateAsync(planId);
      notify(ar.paymentPlans.toastDeleted);
      setDeleteOpen(false);
    } catch (error) {
      setActionError(mapErrorToArabic(error, 'save'));
      setDeleteOpen(false);
    }
  }

  // The database refuses a regeneration once one generated invoice has left draft; say so
  // before the user fills the form again.
  const locked = installments.some((row) => {
    const invoice = row.invoice_id ? invoiceById.get(row.invoice_id) : undefined;
    return invoice !== undefined && invoice.status !== 'draft';
  });

  return (
    <section className="crm-card animate-card-rise rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <h3 className="text-sm font-bold text-slate-900">{ar.paymentPlans.title}</h3>
          <p className="text-[11px] text-slate-500">{ar.paymentPlans.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void issue(0)}
            disabled={issueMutation.isPending}
          >
            <InvoicesIcon />
            {ar.paymentPlans.issueDueButton}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void issue(ALL_HORIZON_DAYS)}
            disabled={issueMutation.isPending}
          >
            <InvoicesIcon />
            {ar.paymentPlans.issueAllButton}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => navigate(`/deals/${dealId}/payment-plan`)}
          >
            <EditIcon />
            {ar.paymentPlans.editButton}
          </Button>
          <Button variant="danger" size="sm" onClick={() => setDeleteOpen(true)}>
            <TrashIcon />
            {ar.paymentPlans.deleteButton}
          </Button>
        </div>
      </div>

      {actionError ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
          {actionError}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200/80 bg-slate-50/60 p-3">
          <p className="text-[11px] text-slate-500">{ar.paymentPlans.kpiPaid}</p>
          <p className="text-base font-bold text-emerald-600 tabular-nums">
            {formatMoneyEGP(summary.paidMinor)}
          </p>
          <p className="text-[11px] text-slate-400">
            {fillTemplate(ar.paymentPlans.kpiPaidHint, { count: summary.paidCount })}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200/80 bg-slate-50/60 p-3">
          <p className="text-[11px] text-slate-500">{ar.paymentPlans.kpiOverdue}</p>
          <p className="text-base font-bold text-rose-600 tabular-nums">
            {formatMoneyEGP(summary.overdueMinor)}
          </p>
          <p className="text-[11px] text-slate-400">
            {fillTemplate(ar.paymentPlans.kpiOverdueHint, { count: summary.overdueCount })}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200/80 bg-slate-50/60 p-3">
          <p className="text-[11px] text-slate-500">{ar.paymentPlans.kpiNext}</p>
          <p className="text-base font-bold text-blue-600 tabular-nums">
            {summary.nextDue ? formatMoneyEGP(summary.nextDue.totalMinor) : '—'}
          </p>
          <p className="text-[11px] text-slate-400">
            {summary.nextDue
              ? fillTemplate(ar.paymentPlans.kpiNextHint, {
                  date: formatCairoDate(summary.nextDue.dueDate),
                })
              : ar.paymentPlans.kpiNextEmpty}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200/80 bg-slate-50/60 p-3">
          <p className="text-[11px] text-slate-500">{ar.paymentPlans.kpiRemaining}</p>
          <p className="text-base font-bold text-slate-900 tabular-nums">
            {formatMoneyEGP(summary.remainingMinor)}
          </p>
          <p className="text-[11px] text-slate-400">
            {fillTemplate(ar.paymentPlans.kpiRemainingHint, {
              count: installments.length - summary.paidCount,
            })}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
        <span>
          {fillTemplate(ar.paymentPlans.kpiInvoiced, {
            count: summary.invoicedCount,
            total: installments.length,
          })}
        </span>
        <span className="tabular-nums">
          {formatMoneyEGP(plan.total_minor)} · {ar.paymentPlans.kinds.down_payment}{' '}
          {formatMoneyEGP(plan.down_payment_minor)} · {plan.installments_count}{' '}
          {ar.paymentPlans.kinds.installment}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[36rem] border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500">
              <th className="py-2 text-start font-medium">{ar.paymentPlans.columns.seq}</th>
              <th className="py-2 text-start font-medium">{ar.paymentPlans.columns.dueDate}</th>
              <th className="py-2 text-start font-medium">{ar.paymentPlans.columns.amount}</th>
              {hasVat ? (
                <th className="py-2 text-start font-medium">{ar.paymentPlans.columns.vat}</th>
              ) : null}
              <th className="py-2 text-start font-medium">{ar.paymentPlans.columns.total}</th>
              <th className="py-2 text-start font-medium">{ar.paymentPlans.columns.invoice}</th>
            </tr>
          </thead>
          <tbody>
            {installments.map((row) => {
              const invoice = row.invoice_id ? invoiceById.get(row.invoice_id) : undefined;
              const total = invoice
                ? invoice.total_minor
                : rowTotalMinor(row.amount_minor, plan.vat_rate_bp);
              return (
                <tr key={row.id} className="border-b border-slate-100 last:border-0">
                  <td className="py-2 font-medium text-slate-800">
                    {rowName(row, totalInstallments)}
                  </td>
                  <td className="py-2 text-slate-600">{formatCairoDate(row.due_date)}</td>
                  <td className="py-2 text-slate-600 tabular-nums">
                    {formatMoneyEGP(row.amount_minor)}
                  </td>
                  {hasVat ? (
                    <td className="py-2 text-slate-600 tabular-nums">
                      {formatMoneyEGP(vatMinor(row.amount_minor, plan.vat_rate_bp))}
                    </td>
                  ) : null}
                  <td className="py-2 font-semibold text-slate-900 tabular-nums">
                    {formatMoneyEGP(total)}
                  </td>
                  <td className="py-2">
                    {invoice ? (
                      <Link
                        to={`/invoices/${invoice.id}`}
                        className="inline-flex items-center gap-1.5 text-blue-600 hover:underline"
                      >
                        <span>
                          {fillTemplate(ar.paymentPlans.invoiceLink, { number: invoice.number })}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                          {statusLabel(invoice)}
                        </span>
                      </Link>
                    ) : (
                      <span className="text-slate-400">{statusLabel(undefined)}</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {draftCount > 0 ? (
        <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11px] font-medium text-slate-700">
          {fillTemplate(ar.paymentPlans.draftInvoicesNotice, { count: draftCount })}
        </p>
      ) : null}

      {summary.uninvoicedDueCount > 0 ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-[11px] font-medium text-amber-800">
          {fillTemplate(ar.paymentPlans.uninvoicedDueNotice, {
            count: summary.uninvoicedDueCount,
          })}
        </p>
      ) : null}

      {locked ? (
        <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600">
          {ar.paymentPlans.lockNotice}
        </p>
      ) : null}

      <div className="space-y-1 border-t border-slate-100 pt-3 text-[11px] leading-relaxed text-slate-500">
        <p>{ar.paymentPlans.invoiceNotice}</p>
        <p>{ar.paymentPlans.noBackgroundJob}</p>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        title={ar.paymentPlans.deleteConfirmTitle}
        message={ar.paymentPlans.deleteConfirmMessage}
        isPending={deleteMutation.isPending}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteOpen(false)}
      />
    </section>
  );
}
