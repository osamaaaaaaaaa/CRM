import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { mapErrorToArabic } from '../../lib/errors';
import { fillTemplate } from '../../lib/template';
import { useRemindersQuery } from '../../features/reminders/queries';
import { useNow } from '../../features/reminders/useNow';
import { relativeDueLabel } from '../../features/reminders/relative';
import {
  dueReminders,
  loadSeenKeys,
  markSeen,
  reminderKey,
  unseenDue,
} from '../../features/reminders/notifications';
import { BellIcon } from '../ui/Icons';
import { ReminderActions } from '../reminders/ReminderActions';
import { useToast } from '../ui/useToast';

interface NotificationBellProps {
  userId: string | null;
}

/**
 * In-app notifications for due reminders.
 *
 * The due list is derived from the tenant's open activities, and "already seen"
 * marks live in this browser. Opening the bell marks what is showing as seen;
 * a reminder that comes due while the tab is open also raises a toast.
 */
export function NotificationBell({ userId }: NotificationBellProps) {
  const now = useNow(30_000);
  const remindersQuery = useRemindersQuery();
  const { notify } = useToast();

  const storage = typeof window === 'undefined' ? null : window.localStorage;
  const userKey = userId ?? 'anonymous';

  const [open, setOpen] = useState(false);
  // AppShell keys this component by user id, so a different user remounts with their own marks.
  const [seen, setSeen] = useState<string[]>(() => loadSeenKeys(storage, userKey));
  const toastedKeys = useRef<Set<string>>(new Set());
  const primed = useRef(false);

  const due = useMemo(
    () => dueReminders(remindersQuery.data ?? [], now),
    [remindersQuery.data, now]
  );
  const unseen = useMemo(() => unseenDue(due, seen), [due, seen]);

  useEffect(() => {
    if (!remindersQuery.data) return;
    // Whatever is already due when the app opens counts as shown: no toast storm on load.
    if (!primed.current) {
      for (const item of due) toastedKeys.current.add(reminderKey(item));
      primed.current = true;
      return;
    }
    for (const item of due) {
      const key = reminderKey(item);
      if (toastedKeys.current.has(key)) continue;
      toastedKeys.current.add(key);
      notify(fillTemplate(ar.reminders.toastDueNow, { subject: item.subject }));
    }
  }, [due, remindersQuery.data, notify]);

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next && due.length > 0) {
      setSeen(markSeen(storage, userKey, due.map(reminderKey)));
    }
  }

  const badge = unseen.length > 9 ? '9+' : String(unseen.length);

  return (
    <div className="relative">
      <button
        type="button"
        aria-label={ar.reminders.bellAria}
        aria-expanded={open}
        title={ar.reminders.bellAria}
        onClick={toggle}
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 shadow-2xs transition-all hover:bg-slate-50 hover:text-slate-900 active:scale-95 cursor-pointer md:h-8 md:w-8"
      >
        <BellIcon className="h-4 w-4" />
        {unseen.length > 0 ? (
          <span className="absolute -top-1.5 -end-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white tabular-nums">
            {badge}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="animate-popover-in fixed inset-x-3 top-16 z-40 rounded-xl border border-slate-200 bg-white p-3 shadow-xl shadow-slate-900/10 sm:absolute sm:inset-x-auto sm:end-0 sm:top-10 sm:w-[min(22rem,calc(100vw-2rem))]">
          <div className="flex items-center justify-between gap-2 pb-2">
            <p className="text-xs font-bold text-slate-900">{ar.reminders.bellTitle}</p>
            {unseen.length > 0 ? (
              <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                {fillTemplate(ar.reminders.bellUnseen, { count: unseen.length })}
              </span>
            ) : null}
          </div>

          {remindersQuery.isLoading ? (
            <p className="py-4 text-center text-xs text-slate-400">{ar.app.loading}</p>
          ) : remindersQuery.isError ? (
            <p className="py-4 text-center text-xs font-medium text-rose-600">
              {mapErrorToArabic(remindersQuery.error)}
            </p>
          ) : due.length === 0 ? (
            <p className="py-4 text-center text-xs text-slate-400">{ar.reminders.bellEmpty}</p>
          ) : (
            <ul className="max-h-72 space-y-2 overflow-y-auto">
              {due.slice(0, 6).map((item) => (
                <li
                  key={item.id}
                  className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-2.5 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-800">{item.subject}</p>
                    <span className="shrink-0 text-[10px] font-medium text-rose-600">
                      {relativeDueLabel(item.due_at, now)}
                    </span>
                  </div>
                  <ReminderActions reminder={item} />
                </li>
              ))}
            </ul>
          )}

          <Link
            to="/reminders"
            onClick={() => setOpen(false)}
            className="mt-2 block border-t border-slate-100 pt-2 text-center text-[11px] font-semibold text-blue-600 hover:underline"
          >
            {ar.reminders.bellViewAll}
          </Link>
        </div>
      ) : null}
    </div>
  );
}
