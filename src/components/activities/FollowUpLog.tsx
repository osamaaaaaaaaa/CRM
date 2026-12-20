import { useId, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { mapErrorToArabic } from '../../lib/errors';
import { formatCairoDateTime, formatCairoTime } from '../../lib/format';
import { fillTemplate } from '../../lib/template';
import { formatActivityKind } from '../../lib/options';
import { useActivitiesQuery } from '../../features/activities/queries';
import { useAddNoteMutation } from '../../features/activities/mutations';
import {
  activitiesFor,
  activityText,
  buildNoteInput,
  groupByDay,
} from '../../features/activities/note';
import type { NoteTarget } from '../../features/activities/note';
import { authorIndex, resolveAuthor } from '../../features/activities/authors';
import { useTeamQuery } from '../../features/team/queries';
import { relativeDueLabel } from '../../features/reminders/relative';
import { useNow } from '../../features/reminders/useNow';
import { Button } from '../ui/Button';
import { SendIcon } from '../ui/Icons';

export interface FollowUpLogProps {
  /** Which record's column an entry is filed against. */
  kind: 'lead' | 'deal' | 'contact';
  recordId: string;
  /** The card's heading, so each screen keeps the wording it already used. */
  title: string;
  /** One line under the heading: what the log holds, in the record's own words. */
  subtitle?: string;
  /**
   * The full activity form, for a call, a meeting or a task. Left out where the record
   * adds everything from this composer, so nothing sends the reader to another page.
   */
  fullLogHref?: string;
  /** owner, admin, sales and support write; a viewer only reads. */
  canWrite: boolean;
  currentUserId: string | null;
  className?: string;
}

/**
 * The follow-up log: who did what, when, newest first, with a box to add to it without
 * leaving the record. Shared by the lead, the deal and the contact page so the three read
 * the same and behave the same.
 */
export function FollowUpLog({
  kind,
  recordId,
  title,
  subtitle,
  fullLogHref,
  canWrite,
  currentUserId,
  className = '',
}: FollowUpLogProps) {
  const activitiesQuery = useActivitiesQuery();
  const teamQuery = useTeamQuery();
  const addNote = useAddNoteMutation();
  const now = useNow();
  const textareaId = useId();

  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);

  const target: NoteTarget =
    kind === 'lead'
      ? { leadId: recordId }
      : kind === 'deal'
        ? { dealId: recordId }
        : { contactId: recordId };

  const entries = useMemo(
    () => activitiesFor(activitiesQuery.data ?? [], kind, recordId),
    [activitiesQuery.data, kind, recordId]
  );
  const days = useMemo(() => groupByDay(entries), [entries]);
  const authors = useMemo(() => authorIndex(teamQuery.data ?? []), [teamQuery.data]);

  async function submit() {
    const input = buildNoteInput(text, target);
    if (!input || addNote.isPending) return;
    setError(null);
    setText('');
    try {
      await addNote.mutateAsync({ ...input, created_by: currentUserId ?? undefined });
    } catch (caught) {
      setError(mapErrorToArabic(caught, 'save'));
      setText(input.description ?? '');
    }
  }

  return (
    <section className={`crm-card rounded-xl ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3.5 sm:px-5">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-slate-900">{title}</h3>
          {subtitle ? <p className="text-xs text-slate-500">{subtitle}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {entries.length > 0 ? (
            <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-600 tabular-nums">
              {fillTemplate(ar.followUp.entryCount, { count: entries.length })}
            </span>
          ) : null}
          {fullLogHref ? (
            <Link
              to={fullLogHref}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 shadow-2xs transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
            >
              {ar.followUp.fullLog}
            </Link>
          ) : null}
        </div>
      </div>

      {canWrite ? (
        <form
          className="space-y-2 border-b border-slate-100 bg-slate-50/60 px-4 py-3 sm:px-5"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <label htmlFor={textareaId} className="block text-xs font-semibold text-slate-700">
            {ar.followUp.composerLabel}
          </label>
          <textarea
            id={textareaId}
            value={text}
            rows={2}
            maxLength={2000}
            placeholder={ar.followUp.composerPlaceholder}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' || event.shiftKey) return;
              if (event.nativeEvent.isComposing) return;
              event.preventDefault();
              void submit();
            }}
            className="w-full resize-y rounded-md border border-slate-200 bg-white p-2.5 text-xs leading-relaxed text-slate-900 shadow-2xs transition-colors placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-500 focus:ring-3 focus:ring-blue-500/12 focus:outline-none"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-400">{ar.followUp.composerHint}</p>
            <Button type="submit" size="sm" disabled={!text.trim() || addNote.isPending}>
              <SendIcon />
              {addNote.isPending ? ar.followUp.composerSending : ar.followUp.composerSend}
            </Button>
          </div>
          {error ? <p className="text-xs font-medium text-rose-600">{error}</p> : null}
        </form>
      ) : null}

      {activitiesQuery.isLoading ? (
        <p className="px-4 py-8 text-center text-xs text-slate-400">{ar.followUp.loading}</p>
      ) : activitiesQuery.isError ? (
        <div className="space-y-2 px-4 py-6 text-center">
          <p className="text-xs text-rose-600">{mapErrorToArabic(activitiesQuery.error)}</p>
          <Button variant="secondary" size="sm" onClick={() => void activitiesQuery.refetch()}>
            {ar.errors.retry}
          </Button>
        </div>
      ) : entries.length === 0 ? (
        <p className="px-4 py-8 text-center text-xs text-slate-400">{ar.followUp.empty}</p>
      ) : (
        <div>
          {days.map((day) => (
            <section key={day.key}>
              <h4 className="border-b border-slate-100 bg-slate-50/40 px-4 py-1.5 text-xs font-semibold text-slate-500 sm:px-5">
                {day.label}
              </h4>
              <ol>
                {day.rows.map((entry) => {
                  const author = resolveAuthor(
                    authors,
                    entry.created_by,
                    ar.followUp.unknownAuthor
                  );
                  const written = activityText(entry.subject, entry.description);
                  return (
                    <li
                      key={entry.id}
                      className="flex items-start gap-3 border-b border-slate-100 px-4 py-3 transition-colors last:border-b-0 hover:bg-slate-50/70 sm:px-5"
                    >
                      <span
                        aria-hidden="true"
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-blue-100 bg-blue-50 text-xs font-bold text-blue-600"
                      >
                        {author.initial}
                      </span>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                          <p className="min-w-0 truncate text-xs font-semibold text-slate-800">
                            {author.name}
                          </p>
                          <time
                            dateTime={entry.created_at}
                            title={`${formatCairoDateTime(entry.created_at)} — ${relativeDueLabel(
                              entry.created_at,
                              now
                            )}`}
                            className="shrink-0 text-xs text-slate-400 tabular-nums"
                          >
                            {formatCairoTime(entry.created_at)}
                          </time>
                        </div>
                        {written.title ? (
                          <p className="break-words text-xs font-semibold text-slate-800">
                            {written.title}
                          </p>
                        ) : null}
                        <p className="whitespace-pre-wrap break-words text-xs leading-relaxed text-slate-600">
                          {written.body}
                        </p>
                        <span className="inline-flex items-center rounded-full border border-slate-200 bg-white px-2 py-0.5 text-xs font-medium text-slate-500">
                          {formatActivityKind(entry.kind)}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
        </div>
      )}
    </section>
  );
}
