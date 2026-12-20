import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { mapErrorToArabic } from '../../lib/errors';
import { SNOOZE_CHOICES, snoozeDueAt } from '../../features/reminders/schedule';
import {
  useCompleteReminderMutation,
  useSnoozeReminderMutation,
} from '../../features/reminders/mutations';
import type { Reminder } from '../../features/reminders/types';
import { CheckIcon, EditIcon } from '../ui/Icons';
import { SearchableSelect } from '../ui/SearchableSelect';
import { useToast } from '../ui/useToast';

interface ReminderActionsProps {
  reminder: Reminder;
  showEdit?: boolean;
}

/** Done + snooze, the two things a due reminder needs. Used by the bell and the list. */
export function ReminderActions({ reminder, showEdit = false }: ReminderActionsProps) {
  const { notify } = useToast();
  const completeReminder = useCompleteReminderMutation();
  const snoozeReminder = useSnoozeReminderMutation();
  const [error, setError] = useState<string | null>(null);

  const snoozeOptions = SNOOZE_CHOICES.map((choice) => ({
    value: choice,
    label: ar.reminders.snoozeOptions[choice],
  }));

  async function handleComplete() {
    setError(null);
    try {
      await completeReminder.mutateAsync({ id: reminder.id, completed: true });
      notify(ar.reminders.toastCompleted);
    } catch (cause) {
      setError(mapErrorToArabic(cause, 'save'));
    }
  }

  async function handleSnooze(choice: string) {
    if (!choice) return;
    setError(null);
    const dueAt = snoozeDueAt(choice as (typeof SNOOZE_CHOICES)[number], new Date());
    try {
      await snoozeReminder.mutateAsync({ id: reminder.id, dueAt: dueAt.toISOString() });
      notify(ar.reminders.toastSnoozed);
    } catch (cause) {
      setError(mapErrorToArabic(cause, 'save'));
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        title={ar.reminders.markDone}
        aria-label={ar.reminders.markDoneAria}
        disabled={completeReminder.isPending}
        onClick={() => void handleComplete()}
        className="inline-flex h-7 items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 text-[11px] font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 disabled:opacity-50 cursor-pointer"
      >
        <CheckIcon className="h-3 w-3" />
        {ar.reminders.markDone}
      </button>

      <div className="w-28">
        <SearchableSelect
          size="sm"
          value=""
          onChange={(choice) => void handleSnooze(choice)}
          options={snoozeOptions}
          placeholder={ar.reminders.snoozeLabel}
        />
      </div>

      {showEdit ? (
        <Link
          to={`/activities/${reminder.id}/edit`}
          title={ar.reminders.editAria}
          aria-label={ar.reminders.editAria}
          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:text-slate-900"
        >
          <EditIcon />
        </Link>
      ) : null}

      {error ? <span className="text-[11px] font-medium text-rose-600">{error}</span> : null}
    </div>
  );
}
