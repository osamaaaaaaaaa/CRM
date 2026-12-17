import { useState } from 'react';
import { ar } from '../../i18n/ar';
import {
  parseDateTimeInput,
  parseDayInput,
  toDateTimeInput,
  toDayInput,
} from '../../lib/dateInput';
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
        if (text.trim() !== '' && parseDayInput(text) === null) setError(ar.common.dateInvalid);
      }}
      placeholder={ar.common.datePlaceholder}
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
          setError(ar.common.momentInvalid);
      }}
      placeholder={ar.common.momentPlaceholder}
      dir="ltr"
      inputMode="numeric"
      disabled={disabled}
      error={error ?? undefined}
    />
  );
}
