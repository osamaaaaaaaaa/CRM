import { useState } from 'react';
import { ar } from '../../i18n/ar';
import { BellIcon } from '../ui/Icons';
import { Button } from '../ui/Button';
import { ReminderForm } from './ReminderForm';
import { defaultReminderSubject } from '../../features/reminders/subject';

interface ReminderLauncherProps {
  kind: 'lead' | 'deal';
  recordId: string;
  recordName: string;
}

/**
 * The "ذكّرني" button and its inline panel, for a lead or a deal page. The
 * panel takes a full row (`basis-full`) so it drops under the button row
 * instead of squeezing into it.
 */
export function ReminderLauncher({ kind, recordId, recordName }: ReminderLauncherProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen((prev) => !prev)}>
        <BellIcon />
        {ar.reminders.quickAddButton}
      </Button>

      {open ? (
        <div className="crm-card animate-popover-in basis-full rounded-xl border-blue-200 bg-blue-50/30 p-4">
          <h3 className="pb-3 text-sm font-bold text-blue-700">{ar.reminders.composerTitle}</h3>
          <ReminderForm
            defaultSubject={defaultReminderSubject(kind, recordName)}
            leadId={kind === 'lead' ? recordId : null}
            dealId={kind === 'deal' ? recordId : null}
            onCreated={() => setOpen(false)}
            onCancel={() => setOpen(false)}
          />
        </div>
      ) : null}
    </>
  );
}
