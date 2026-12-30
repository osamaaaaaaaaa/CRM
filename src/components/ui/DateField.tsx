import { useState } from 'react';
import { t } from '../../i18n';
import {
  parseDateTimeInput,
  parseDayInput,
  toDateTimeInput,
  toDayInput,
} from '../../lib/dateInput';
import { FieldShell, fieldBoxClass } from './Field';
import { Input } from './Input';

/**
 * A day typed as `14/12/2026`, and a moment typed as `14/12/2026 20:41`. The value handed
 * to the caller is always the machine form (`YYYY-MM-DD`, or the instant in ISO), so the
 * screens keep working in the shapes their queries already use.
 */
interface DayFieldProps {
  label: string;
  /** `YYYY-MM-DD`, or empty. */
  value: string;
  onChange: (day: string) => void;
  disabled?: boolean;
  id?: string;
  /** A message from the caller's own validation, shown instead of the format hint. */
  error?: string;
}

interface MomentFieldProps {
  label: string;
  /** An instant in ISO, or empty. */
  value: string;
  onChange: (iso: string) => void;
  disabled?: boolean;
  id?: string;
}

export function DateField({
  label,
  value,
  onChange,
  disabled,
  id,
  error: outerError,
}: DayFieldProps) {
  // The typed text and the value it was typed for are kept together, so a value the caller
  // changes (a preset, a reset) is picked up on the next render without an effect.
  const [draft, setDraft] = useState({ value, text: toDayInput(value) });
  const [error, setError] = useState<string | null>(null);
  let text = draft.text;
  if (draft.value !== value) {
    text = toDayInput(value);
    setDraft({ value, text });
    setError(null);
  }

  function handleChange(next: string) {
    setDraft({ value, text: next });
    setError(null);
    if (next.trim() === '') {
      onChange('');
      return;
    }
    const day = parseDayInput(next);
    if (day) onChange(day);
  }

  return (
    <Input
      id={id}
      label={label}
      value={text}
      onChange={(event) => handleChange(event.target.value)}
      onBlur={() => {
        if (text.trim() !== '' && parseDayInput(text) === null) setError(t.common.dateInvalid);
      }}
      placeholder={t.common.datePlaceholder}
      dir="ltr"
      inputMode="numeric"
      disabled={disabled}
      error={error ?? outerError}
    />
  );
}

export function MomentField({ label, value, onChange, disabled, id }: MomentFieldProps) {
  const [draft, setDraft] = useState({ value, text: toDateTimeInput(value) });
  const [error, setError] = useState<string | null>(null);
  let text = draft.text;
  if (draft.value !== value) {
    text = toDateTimeInput(value);
    setDraft({ value, text });
    setError(null);
  }

  function handleChange(next: string) {
    setDraft({ value, text: next });
    setError(null);
    if (next.trim() === '') {
      onChange('');
      return;
    }
    const moment = parseDateTimeInput(next);
    if (moment) onChange(moment);
  }

  return (
    <Input
      id={id}
      label={label}
      value={text}
      onChange={(event) => handleChange(event.target.value)}
      onBlur={() => {
        if (text.trim() !== '' && parseDateTimeInput(text) === null)
          setError(t.common.momentInvalid);
      }}
      placeholder={t.common.momentPlaceholder}
      dir="ltr"
      inputMode="numeric"
      disabled={disabled}
      error={error ?? undefined}
    />
  );
}

/**
 * A day from the browser's own calendar.
 *
 * The same value contract as `DateField` (`YYYY-MM-DD` in, `YYYY-MM-DD` out), but the person
 * picks it instead of typing it, so a day that does not exist cannot be entered and the field
 * reads in the reader's own date order. The calendar button is the field itself: `type="date"`
 * already draws one, and it is the only control here that also works with a keyboard and a
 * screen reader on every phone.
 */
interface DayFieldProps {
  label: string;
  /** `YYYY-MM-DD`, or empty. */
  value: string;
  onChange: (day: string) => void;
  required?: boolean;
  help?: string;
  error?: string;
  disabled?: boolean;
  id?: string;
  name?: string;
}

export function DayField({
  label,
  value,
  onChange,
  required = false,
  help,
  error,
  disabled = false,
  id,
  name,
}: DayFieldProps) {
  const inputId = id ?? name;
  return (
    <FieldShell htmlFor={inputId} label={label} required={required} help={help} error={error}>
      <div className={`${fieldBoxClass(error)} relative`}>
        <input
          id={inputId}
          name={name}
          type="date"
          value={value}
          disabled={disabled}
          data-empty={value ? undefined : 'true'}
          aria-required={required || undefined}
          aria-invalid={error ? true : undefined}
          onChange={(event) => onChange(event.target.value)}
          className="crm-day h-full min-w-0 flex-1 bg-transparent ps-3 pe-9 text-start text-sm text-slate-900 focus:outline-none disabled:bg-slate-50 disabled:text-slate-400"
        />
        {value ? null : (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 start-3 flex items-center text-sm text-slate-400"
          >
            {t.common.datePlaceholder}
          </span>
        )}
      </div>
    </FieldShell>
  );
}

/**
 * The clock half of a moment.
 *
 * `type="time"` for the same reason `DayField` uses `type="date"`: the browser's own control
 * cannot produce a time that does not exist, and the value stays the `HH:mm` the caller turns
 * into an instant.
 */
interface TimeFieldProps {
  label: string;
  /** `HH:mm`, or empty. */
  value: string;
  onChange: (time: string) => void;
  required?: boolean;
  help?: string;
  error?: string;
  disabled?: boolean;
  id?: string;
  name?: string;
}

export function TimeField({
  label,
  value,
  onChange,
  required = false,
  help,
  error,
  disabled = false,
  id,
  name,
}: TimeFieldProps) {
  const inputId = id ?? name;
  return (
    <FieldShell htmlFor={inputId} label={label} required={required} help={help} error={error}>
      <div className={`${fieldBoxClass(error)} relative`}>
        <input
          id={inputId}
          name={name}
          type="time"
          value={value}
          disabled={disabled}
          data-empty={value ? undefined : 'true'}
          aria-required={required || undefined}
          aria-invalid={error ? true : undefined}
          onChange={(event) => onChange(event.target.value)}
          className="crm-day crm-time h-full min-w-0 flex-1 bg-transparent ps-3 pe-9 text-start text-sm text-slate-900 focus:outline-none disabled:bg-slate-50 disabled:text-slate-400"
        />
        {value ? null : (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 start-3 flex items-center text-sm text-slate-400"
          >
            {t.form.timeHint}
          </span>
        )}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 end-3 flex items-center text-slate-400"
        >
          <svg
            viewBox="0 0 16 16"
            className="h-3.5 w-3.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
          >
            <circle cx="8" cy="8" r="6.2" />
            <path d="M8 4.6V8l2.4 1.6" strokeLinecap="round" />
          </svg>
        </span>
      </div>
    </FieldShell>
  );
}
