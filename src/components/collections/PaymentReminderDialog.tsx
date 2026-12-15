import { useState } from 'react';
import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import { daysLate } from '../../features/collections/aging';
import { whatsAppLink } from '../../features/collections/contact';
import {
  PAYMENT_TEMPLATES,
  buildPaymentMessage,
  type PaymentTemplateId,
} from '../../features/collections/messages';
import { useLogPaymentReminderMutation } from '../../features/collections/mutations';
import type { Invoice } from '../../features/invoices/types';
import { Button } from '../ui/Button';
import { CopyIcon, WhatsAppIcon } from '../ui/Icons';
import { useToast } from '../ui/useToast';

interface PaymentReminderDialogProps {
  invoice: Invoice;
  customerName: string;
  phone: string | null;
  onClose: () => void;
}

/**
 * The chase itself: pick a wording, edit it, then open WhatsApp with it or copy it, and log the
 * send on the customer's history either way. The two firm wordings are only offered once the
 * invoice is actually late, because they name how many days it is over.
 */
export function PaymentReminderDialog({
  invoice,
  customerName,
  phone,
  onClose,
}: PaymentReminderDialogProps) {
  const { notify } = useToast();
  const logReminder = useLogPaymentReminderMutation();
  const late = daysLate(invoice);
  const offered = late > 0 ? PAYMENT_TEMPLATES : (['polite'] as const);

  const context = {
    customerName: customerName || invoice.buyer_name,
    invoiceNumber: invoice.number,
    amountMinor: invoice.total_minor,
    dueDate: invoice.due_date,
    daysLate: late,
    sellerName: invoice.seller_name,
  };

  const [templateId, setTemplateId] = useState<PaymentTemplateId>('polite');
  const [text, setText] = useState(() => buildPaymentMessage('polite', context));
  const [error, setError] = useState<string | null>(null);

  const link = whatsAppLink(phone, text);

  function chooseTemplate(id: PaymentTemplateId) {
    setTemplateId(id);
    setText(buildPaymentMessage(id, context));
  }

  async function record(channel: 'whatsapp' | 'copy') {
    setError(null);
    try {
      await logReminder.mutateAsync({ invoice, message: text.trim(), channel });
      notify(
        channel === 'whatsapp'
          ? ar.collections.reminder.loggedWhatsApp
          : ar.collections.reminder.loggedCopy
      );
      onClose();
    } catch {
      setError(ar.collections.reminder.logFailed);
    }
  }

  function handleWhatsApp() {
    if (!link) return;
    window.open(link, '_blank', 'noopener,noreferrer');
    void record('whatsapp');
  }

  async function handleCopy() {
    setError(null);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      setError(ar.collections.reminder.copyFailed);
      return;
    }
    await record('copy');
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-3 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-reminder-title"
    >
      <div className="animate-popover-in max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white p-5 shadow-2xl space-y-4">
        <div className="space-y-1">
          <h2 id="payment-reminder-title" className="text-sm font-bold text-slate-900 text-start">
            {ar.collections.reminder.title}
          </h2>
          <p className="text-xs text-slate-500 text-start">
            {fillTemplate(ar.collections.reminder.subtitle, {
              number: invoice.number,
              customer: customerName || invoice.buyer_name,
            })}
          </p>
        </div>

        <div className="space-y-1.5">
          <p className="text-[11px] font-medium text-slate-500">
            {ar.collections.reminder.templateLabel}
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            {offered.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => chooseTemplate(id)}
                className={`inline-flex h-7 items-center rounded-md border px-2.5 text-xs transition-all cursor-pointer ${
                  templateId === id
                    ? 'border-blue-600 bg-blue-600 font-semibold text-white shadow-xs shadow-blue-600/20'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700'
                }`}
              >
                {ar.collections.templateLabels[id]}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="payment-reminder-text" className="text-[11px] font-medium text-slate-500">
            {ar.collections.reminder.messageLabel}
          </label>
          <textarea
            id="payment-reminder-text"
            value={text}
            onChange={(event) => setText(event.target.value)}
            rows={6}
            className="w-full resize-y rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 text-xs leading-relaxed text-slate-800 focus:border-blue-500 focus:bg-white focus:outline-none"
          />
        </div>

        {error ? (
          <p className="rounded-lg border border-rose-200 bg-rose-50 p-2 text-[11px] font-medium text-rose-700">
            {error}
          </p>
        ) : null}

        {phone ? (
          <p className="text-[11px] text-slate-400 tabular-nums" dir="ltr">
            {fillTemplate(ar.collections.reminder.phoneLabel, { phone })}
          </p>
        ) : (
          <p className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-[11px] text-amber-800">
            {ar.collections.reminder.noPhone}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
          <Button variant="secondary" size="sm" onClick={onClose}>
            {ar.collections.reminder.close}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void handleCopy()}
            disabled={logReminder.isPending || text.trim().length === 0}
          >
            <CopyIcon />
            {ar.collections.reminder.copyButton}
          </Button>
          <Button
            size="sm"
            onClick={handleWhatsApp}
            disabled={!link || logReminder.isPending || text.trim().length === 0}
          >
            <WhatsAppIcon />
            {ar.collections.reminder.sendWhatsApp}
          </Button>
        </div>
      </div>
    </div>
  );
}
