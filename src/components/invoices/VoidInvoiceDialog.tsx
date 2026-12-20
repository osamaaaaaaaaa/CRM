import { useState } from 'react';
import { createPortal } from 'react-dom';
import { ar } from '../../i18n/ar';
import { mapErrorToArabic } from '../../lib/errors';
import type { Invoice } from '../../features/invoices/types';
import { useVoidInvoiceMutation } from '../../features/invoices/mutations';
import { Button } from '../ui/Button';
import { Textarea } from '../ui/Input';
import { useToast } from '../ui/useToast';

interface VoidInvoiceDialogProps {
  invoice: Invoice;
  onClose: () => void;
}

/**
 * Cancelling an invoice, with the reason the record needs.
 *
 * The number stays where it is: a cancelled invoice keeps its place in the series, so the
 * series has no gaps and the paper the customer may still be holding still resolves to a row.
 */
export function VoidInvoiceDialog({ invoice, onClose }: VoidInvoiceDialogProps) {
  const { notify } = useToast();
  const voidInvoice = useVoidInvoiceMutation();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setError(null);
    if (reason.trim().length < 3) {
      setError(ar.invoices.voidReasonRequired);
      return;
    }
    try {
      await voidInvoice.mutateAsync({ id: invoice.id, reason });
      notify(ar.invoices.toastVoided);
      onClose();
    } catch (submitError) {
      setError(mapErrorToArabic(submitError, 'save'));
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-4 backdrop-blur-[2px] sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="void-dialog-title"
    >
      <div className="animate-popover-in w-full max-w-md space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6">
        <div className="space-y-1.5">
          <h2 id="void-dialog-title" className="text-sm font-semibold text-slate-900 text-start">
            {ar.invoices.voidTitle}
          </h2>
          <p className="text-xs leading-relaxed text-slate-500 text-start">
            {ar.invoices.voidMessage}
          </p>
        </div>

        <Textarea
          label={ar.invoices.voidReasonLabel}
          placeholder={ar.invoices.voidReasonPlaceholder}
          rows={3}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          error={error ?? undefined}
          autoFocus
        />

        <p className="text-[11px] text-slate-400">{ar.invoices.voidKeepsNumberHint}</p>

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
          <Button variant="secondary" size="sm" onClick={onClose} disabled={voidInvoice.isPending}>
            {ar.common.cancel}
          </Button>
          <Button
            variant="danger"
            size="sm"
            onClick={() => void submit()}
            disabled={voidInvoice.isPending}
          >
            {ar.invoices.voidConfirm}
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
}
