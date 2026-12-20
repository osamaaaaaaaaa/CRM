import { useState } from 'react';
import { createPortal } from 'react-dom';
import { ar } from '../../i18n/ar';
import { mapErrorToArabic } from '../../lib/errors';
import { formatMoneyEGP, minorToEgpInput, parseEgpToMinor } from '../../lib/format';
import { fillTemplate } from '../../lib/template';
import { todayInCairo } from '../../features/invoices/status';
import type { Invoice } from '../../features/invoices/types';
import { useRecordPaymentMutation } from '../../features/payments/mutations';
import { PAYMENT_METHODS, type PaymentMethod } from '../../features/payments/types';
import { Button } from '../ui/Button';
import { Input, Textarea } from '../ui/Input';
import { DateField } from '../ui/DateField';
import { SearchableSelect } from '../ui/SearchableSelect';
import { useToast } from '../ui/useToast';

interface PaymentDialogProps {
  invoice: Invoice;
  /** What is still owed on the invoice, in piastres. */
  remainingMinor: number;
  onClose: () => void;
}

/**
 * One receipt against one invoice.
 *
 * The amount starts on the remainder, because paying in full is the common case, and typing
 * less is how a partial payment is recorded. Over-payment is refused here and again by the
 * database, so the invoice can never show more money than the customer owes.
 */
export function PaymentDialog({ invoice, remainingMinor, onClose }: PaymentDialogProps) {
  const { notify } = useToast();
  const recordPayment = useRecordPaymentMutation();

  const [amount, setAmount] = useState(() => minorToEgpInput(remainingMinor));
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [paidOn, setPaidOn] = useState(() => todayInCairo());
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const parsed = parseEgpToMinor(amount);
  const remainingAfter = parsed === null ? remainingMinor : Math.max(0, remainingMinor - parsed);

  async function submit() {
    setError(null);

    if (parsed === null || parsed <= 0) {
      setError(ar.invoices.paymentDialog.errorAmount);
      return;
    }
    if (parsed > remainingMinor) {
      setError(
        fillTemplate(ar.invoices.paymentDialog.errorExceeds, {
          remaining: formatMoneyEGP(remainingMinor),
        })
      );
      return;
    }
    if (!paidOn) {
      setError(ar.invoices.paymentDialog.errorDate);
      return;
    }

    try {
      await recordPayment.mutateAsync({
        invoice_id: invoice.id,
        amount_minor: parsed,
        method,
        paid_on: paidOn,
        reference: reference || null,
        note: note || null,
      });
      notify(ar.invoices.toastPayment);
      onClose();
    } catch (submitError) {
      // The database refuses the same cases with a sentence of its own, which is what a second
      // tab or a stale balance gets; show it instead of a generic failure.
      setError(mapErrorToArabic(submitError, 'save'));
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-4 backdrop-blur-[2px] sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-dialog-title"
    >
      <div className="animate-popover-in max-h-[92vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6">
        <div className="space-y-1">
          <h2 id="payment-dialog-title" className="text-sm font-semibold text-slate-900 text-start">
            {ar.invoices.paymentDialog.title}
          </h2>
          <p className="text-xs text-slate-500 text-start">
            {fillTemplate(ar.invoices.paymentDialog.subtitle, {
              number: invoice.number,
              remaining: formatMoneyEGP(remainingMinor),
            })}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            label={ar.invoices.paymentDialog.amountLabel}
            inputMode="decimal"
            suffix={ar.common.egpUnit}
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            autoFocus
          />
          <DateField
            label={ar.invoices.paymentDialog.dateLabel}
            value={paidOn}
            onChange={setPaidOn}
          />
          <SearchableSelect
            label={ar.invoices.paymentDialog.methodLabel}
            value={method}
            onChange={(next) => setMethod(next as PaymentMethod)}
            options={PAYMENT_METHODS.map((value) => ({
              value,
              label: ar.invoices.paymentMethods[value],
            }))}
          />
          <Input
            label={ar.invoices.paymentDialog.referenceLabel}
            placeholder={ar.invoices.paymentDialog.referencePlaceholder}
            value={reference}
            onChange={(event) => setReference(event.target.value)}
          />
        </div>

        <Textarea
          label={ar.invoices.paymentDialog.noteLabel}
          placeholder={ar.invoices.paymentDialog.notePlaceholder}
          rows={2}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />

        <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs">
          <span className="text-slate-500">{ar.invoices.remainingLabel}</span>
          <span className="font-bold text-slate-900 tabular-nums">
            {fillTemplate(ar.invoices.paymentDialog.remainingAfter, {
              amount: formatMoneyEGP(remainingAfter),
            })}
          </span>
        </div>

        {error ? (
          <p className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs font-medium text-rose-700">
            {error}
          </p>
        ) : null}

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
          <Button
            variant="secondary"
            size="sm"
            onClick={onClose}
            disabled={recordPayment.isPending}
          >
            {ar.common.cancel}
          </Button>
          <Button size="sm" onClick={() => void submit()} disabled={recordPayment.isPending}>
            {recordPayment.isPending
              ? ar.invoices.paymentDialog.saving
              : ar.invoices.paymentDialog.submit}
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
}
