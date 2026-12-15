import type { Activity } from '../activities/types';

/**
 * A reminder is an `activities` row with a due time and no completion: the same
 * table the timeline already reads, so no new schema and no new policy.
 */
export type Reminder = Activity;

export const REMINDER_KIND = 'task';

export type ReminderPriority = 'low' | 'medium' | 'high';

export interface ReminderInput {
  subject: string;
  /** ISO instant. */
  dueAt: string;
  priority?: ReminderPriority;
  leadId?: string | null;
  dealId?: string | null;
  contactId?: string | null;
  companyId?: string | null;
}
