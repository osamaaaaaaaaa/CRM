import { supabase } from '../../lib/supabase';
import type { Activity } from '../activities/types';
import type { Invoice } from '../invoices/types';
import { paymentReminderSubject } from './messages';

export type ReminderChannel = 'whatsapp' | 'copy';

export interface PaymentReminderLog {
  invoice: Invoice;
  message: string;
  channel: ReminderChannel;
}

/**
 * Record a chase on the customer's history.
 *
 * It is an `activities` row like every other touch: kind `whatsapp` when the message went out
 * through WhatsApp, `note` when it was copied and sent by hand, completed at once because the
 * chase has happened. The invoice links the row to the same contact, company and deal the
 * invoice is on, and the invoice number goes in the subject so the history reads true.
 */
export async function logPaymentReminder({
  invoice,
  message,
  channel,
}: PaymentReminderLog): Promise<Activity> {
  const { data, error } = await supabase
    .from('activities')
    .insert({
      kind: channel === 'whatsapp' ? 'whatsapp' : 'note',
      subject: paymentReminderSubject(invoice.number),
      description: message,
      completed_at: new Date().toISOString(),
      contact_id: invoice.contact_id,
      company_id: invoice.company_id,
      deal_id: invoice.deal_id,
    })
    .select('*')
    .single();
  if (error) throw error;
  return data;
}
