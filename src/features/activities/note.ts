import { cairoDayKey, formatCairoDate } from '../../lib/format';
import type { Activity, ActivityInsert } from './types';

/** `activities.subject` is `char_length between 1 and 200`; a note's first line has to fit. */
export const NOTE_SUBJECT_MAX = 200;

/** The record a follow-up note is filed against. Exactly one of the three is set. */
export interface NoteTarget {
  leadId?: string | null;
  dealId?: string | null;
  contactId?: string | null;
}

/**
 * The row an inline composer writes. A note carries its whole text in `description` and
 * its first line as the subject, because `subject` is required and capped at 200 while
 * the box the person types in is not. Null when the box holds only whitespace, so the
 * caller does not have to test the text twice.
 *
 * `id` is set only for a comment that carries a recording: the audio is stored under that
 * id before the row exists, so the row has to be the same one. `audioSubject` is the
 * subject a recording-only comment takes when nobody typed anything.
 */
export type NoteInput = ActivityInsert & { created_by?: string; id?: string };

export function buildNoteInput(
  text: string,
  target: NoteTarget,
  audioSubject?: string
): NoteInput | null {
  const body = text.trim();
  const subject = firstLine(body) || (audioSubject ?? '').trim();
  if (!subject) return null;
  return {
    kind: 'note',
    subject: subject.slice(0, NOTE_SUBJECT_MAX),
    description: body || null,
    lead_id: target.leadId ?? null,
    deal_id: target.dealId ?? null,
    contact_id: target.contactId ?? null,
  };
}

function firstLine(text: string): string {
  const line = (text.split(/\r?\n/, 1)[0] ?? '').trim();
  return line.slice(0, NOTE_SUBJECT_MAX);
}

/**
 * What to print for one entry. A note stores the same words twice (its subject is its
 * first line), so the body wins and the subject is dropped when it is already inside it.
 * Other kinds keep both: their subject is a real title.
 */
export function activityText(
  subject: string,
  description: string | null | undefined
): { title: string | null; body: string } {
  const title = subject.trim();
  const body = (description ?? '').trim();
  if (!body) return { title: null, body: title };
  if (title && body.startsWith(title)) return { title: null, body };
  return { title: title || null, body };
}

/** The entries of one record, newest first. */
export function activitiesFor(
  rows: Activity[],
  target: 'lead' | 'deal' | 'contact',
  recordId: string
): Activity[] {
  const column = target === 'lead' ? 'lead_id' : target === 'deal' ? 'deal_id' : 'contact_id';
  return rows
    .filter((row) => row[column] === recordId)
    .sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0));
}

/** One day of the log, newest day first, the entries inside it newest first. */
export interface ActivityDay {
  key: string;
  label: string;
  rows: Activity[];
}

/**
 * The log read as a record: a heading per day, so a long history stays legible without
 * a card around every entry. Rows already arrive newest first from `activitiesFor`.
 */
export function groupByDay(rows: Activity[]): ActivityDay[] {
  const days: ActivityDay[] = [];
  for (const row of rows) {
    const key = cairoDayKey(row.created_at);
    const last = days[days.length - 1];
    if (last && last.key === key) {
      last.rows.push(row);
      continue;
    }
    days.push({ key, label: formatCairoDate(row.created_at), rows: [row] });
  }
  return days;
}
