import { useMemo, useState } from 'react';
import { ar } from '../../i18n/ar';
import { mapErrorToArabic } from '../../lib/errors';
import { useCreateReminderMutation } from '../../features/reminders/mutations';
import {
  REMINDER_PRESETS,
  parseDateTimeInputValue,
  presetDueAt,
  toDateTimeInputValue,
  type ReminderPreset,
} from '../../features/reminders/schedule';
import { useLeadsQuery } from '../../features/leads/queries';
import { useDealsQuery } from '../../features/deals/queries';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { SearchableSelect } from '../ui/SearchableSelect';
import { useToast } from '../ui/useToast';

interface ReminderFormProps {
  /** Prefilled subject, already filled from the record the reminder hangs off. */
  defaultSubject: string;
  leadId?: string | null;
  dealId?: string | null;
  contactId?: string | null;
  companyId?: string | null;
  /** The reminders screen lets the user attach the reminder to a lead or deal. */
  showLinkSelects?: boolean;
  onCreated?: () => void;
  onCancel?: () => void;
}

export function ReminderForm({
  defaultSubject,
  leadId = null,
  dealId = null,
  contactId = null,
  companyId = null,
  showLinkSelects = false,
  onCreated,
  onCancel,
}: ReminderFormProps) {
  const { notify } = useToast();
  const createReminder = useCreateReminderMutation();
  const leadsQuery = useLeadsQuery();
  const dealsQuery = useDealsQuery();

  const [subject, setSubject] = useState(defaultSubject);
  const [preset, setPreset] = useState<ReminderPreset | null>('tomorrow_morning');
  const [dueValue, setDueValue] = useState(() =>
    toDateTimeInputValue(presetDueAt('tomorrow_morning', new Date()))
  );
  const [linkedLeadId, setLinkedLeadId] = useState(leadId ?? '');
  const [linkedDealId, setLinkedDealId] = useState(dealId ?? '');
  const [error, setError] = useState<string | null>(null);

  const leadOptions = useMemo(
    () => [
      { value: '', label: ar.common.none },
      ...(leadsQuery.data ?? []).map((lead) => ({ value: lead.id, label: lead.name })),
    ],
    [leadsQuery.data]
  );

  const dealOptions = useMemo(
    () => [
      { value: '', label: ar.common.none },
      ...(dealsQuery.data ?? []).map((deal) => ({ value: deal.id, label: deal.title })),
    ],
    [dealsQuery.data]
  );

  function choosePreset(next: ReminderPreset) {
    setPreset(next);
    setDueValue(toDateTimeInputValue(presetDueAt(next, new Date())));
    setError(null);
  }

  async function handleSubmit() {
    const trimmed = subject.trim();
    if (!trimmed) {
      setError(ar.reminders.errorSubject);
      return;
    }
    const due = parseDateTimeInputValue(dueValue);
    if (!due) {
      setError(ar.reminders.errorDue);
      return;
    }

    setError(null);
    try {
      await createReminder.mutateAsync({
        subject: trimmed,
        dueAt: due.toISOString(),
        leadId: linkedLeadId || leadId,
        dealId: linkedDealId || dealId,
        contactId,
        companyId,
      });
      notify(ar.reminders.toastCreated);
      onCreated?.();
    } catch (cause) {
      setError(mapErrorToArabic(cause) || ar.reminders.errorCreate);
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Input
          name="reminder_subject"
          label={ar.reminders.subjectLabel}
          placeholder={ar.reminders.subjectPlaceholder}
          value={subject}
          maxLength={200}
          onChange={(event) => setSubject(event.target.value)}
        />
        <Input
          name="reminder_due"
          label={ar.reminders.dueLabel}
          type="datetime-local"
          dir="ltr"
          value={dueValue}
          onChange={(event) => {
            setDueValue(event.target.value);
            setPreset(null);
            setError(null);
          }}
        />
      </div>

      <div className="space-y-2">
        <p className="text-[11px] font-semibold text-slate-500">{ar.reminders.presetsTitle}</p>
        <div className="flex flex-wrap gap-1.5">
          {REMINDER_PRESETS.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => choosePreset(option)}
              className={`h-7 rounded-full border px-3 text-xs transition-all cursor-pointer ${
                preset === option
                  ? 'border-blue-600 bg-blue-600 text-white font-semibold shadow-2xs'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700'
              }`}
            >
              {ar.reminders.presets[option]}
            </button>
          ))}
        </div>
      </div>

      {showLinkSelects ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <SearchableSelect
            label={ar.reminders.linkLeadLabel}
            value={linkedLeadId}
            onChange={setLinkedLeadId}
            options={leadOptions}
          />
          <SearchableSelect
            label={ar.reminders.linkDealLabel}
            value={linkedDealId}
            onChange={setLinkedDealId}
            options={dealOptions}
          />
        </div>
      ) : null}

      {error ? <p className="text-xs font-medium text-rose-600">{error}</p> : null}

      <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
        {onCancel ? (
          <Button variant="secondary" size="sm" onClick={onCancel}>
            {ar.reminders.cancelButton}
          </Button>
        ) : null}
        <Button size="sm" disabled={createReminder.isPending} onClick={() => void handleSubmit()}>
          {ar.reminders.saveButton}
        </Button>
      </div>
    </div>
  );
}
