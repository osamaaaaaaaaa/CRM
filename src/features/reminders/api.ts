import { supabase } from '../../lib/supabase';
import { REMINDER_KIND, type Reminder, type ReminderInput } from './types';

const OPEN_REMINDER_LIMIT = 300;

/**
 * Open reminders for the signed-in tenant. RLS scopes the rows; the client
 * never sends `tenant_id`.
 */
export async function listOpenReminders(): Promise<Reminder[]> {
  const { data, error } = await supabase
    .from('activities')
    .select('*')
    .is('completed_at', null)
    .not('due_at', 'is', null)
    .order('due_at', { ascending: true })
    .limit(OPEN_REMINDER_LIMIT);
  if (error) throw error;
  return data;
}

export async function createReminder(input: ReminderInput): Promise<Reminder> {
  const { data, error } = await supabase
    .from('activities')
    .insert({
      kind: REMINDER_KIND,
      subject: input.subject,
      due_at: input.dueAt,
      priority: input.priority ?? 'medium',
      lead_id: input.leadId ?? null,
      deal_id: input.dealId ?? null,
      contact_id: input.contactId ?? null,
      company_id: input.companyId ?? null,
    })
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function setReminderCompleted(id: string, completed: boolean): Promise<Reminder> {
  const { data, error } = await supabase
    .from('activities')
    .update({ completed_at: completed ? new Date().toISOString() : null })
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function snoozeReminder(id: string, dueAt: string): Promise<Reminder> {
  const { data, error } = await supabase
    .from('activities')
    .update({ due_at: dueAt })
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function deleteReminder(id: string): Promise<void> {
  const { error } = await supabase.from('activities').delete().eq('id', id);
  if (error) throw error;
}
