import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import { supabase } from '../../lib/supabase';
import { callRpc } from '../../lib/rpc';
import { todayKeys } from './queries';

/**
 * The four answers a broker gives after a call. «تم التواصل» is not one of them: the button
 * records what was said, because a log that says only "contacted" tells the next person
 * nothing and makes the whole history worthless.
 */
export type TodayOutcome = 'answered' | 'no_answer' | 'busy' | 'callback';

export const TODAY_OUTCOMES: readonly TodayOutcome[] = [
  'answered',
  'no_answer',
  'busy',
  'callback',
];

export interface LogContactTarget {
  kind: 'lead' | 'deal' | 'invoice';
  id: string;
  name: string;
  dealId?: string | null;
  contactId?: string | null;
  companyId?: string | null;
  invoiceNumber?: string | null;
}

export interface LogContactInput {
  target: LogContactTarget;
  outcome: TodayOutcome;
  note: string;
}

function subjectFor(target: LogContactTarget): string {
  if (target.kind === 'deal') {
    return fillTemplate(ar.today.log.dealSubject, { name: target.name });
  }
  if (target.kind === 'invoice') {
    return fillTemplate(ar.today.log.invoiceSubject, {
      number: target.invoiceNumber ?? target.name,
    });
  }
  return fillTemplate(ar.today.log.leadSubject, { name: target.name });
}

/**
 * One logged call, on whichever record the row was about.
 *
 * A lead goes through `log_lead_contact`, the same function the dormant list uses: it writes
 * the activity and moves a brand-new lead to «اتواصل». A deal or an invoice has no such
 * function, so the row is the same `activities` insert the WhatsApp launcher and the payment
 * chase already write — completed at once, because the call has happened.
 */
export async function logContact(input: LogContactInput): Promise<void> {
  const note = input.note.trim();
  const subject = subjectFor(input.target);

  if (input.target.kind === 'lead') {
    await callRpc<string>('log_lead_contact', {
      p_lead_id: input.target.id,
      p_outcome: input.outcome,
      p_subject: subject,
      p_kind: 'call',
      p_note: note || null,
    });
    return;
  }

  const { error } = await supabase.from('activities').insert({
    kind: 'call',
    subject,
    description: note || null,
    completed_at: new Date().toISOString(),
    outcome: input.outcome,
    deal_id: input.target.dealId ?? null,
    contact_id: input.target.contactId ?? null,
    company_id: input.target.companyId ?? null,
  });
  if (error) throw error;
}

export function useLogContactMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: logContact,
    onSuccess: () => {
      // The row leaves because the records it was ranked on changed, not because it was
      // hidden: the list is recomputed from what was just written.
      void queryClient.invalidateQueries({ queryKey: todayKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['leads'] });
      void queryClient.invalidateQueries({ queryKey: ['activities'] });
      void queryClient.invalidateQueries({ queryKey: ['dormant'] });
      void queryClient.invalidateQueries({ queryKey: ['collections'] });
      void queryClient.invalidateQueries({ queryKey: ['deals'] });
    },
  });
}
