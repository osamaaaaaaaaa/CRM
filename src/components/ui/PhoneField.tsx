import { useState } from 'react';
import { t } from '../../i18n';
import { FieldShell, fieldBoxClass } from './Field';

/**
 * A phone number that is masked as it is typed, with the country named beside it.
 *
 * Egyptian numbers are the default: `01012345678` becomes `0101 234 5678` as it is typed, and
 * the field says which country that grouping belongs to. A number typed with a leading `+` is
 * left in international shape and grouped in threes, because that is the only shape the
 * database stores anyway. The caller still receives the digits it needs to normalise.
 */
interface PhoneFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  help?: string;
  error?: string;
  disabled?: boolean;
  id?: string;
  name?: string;
}

/** Arabic-Indic digits, written as escapes so no Arabic literal sits outside the dictionary. */
const ARABIC_DIGITS = '\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669';

function toLatinDigits(text: string): string {
  return text.replace(/[\u0660-\u0669]/g, (d) => String(ARABIC_DIGITS.indexOf(d)));
}

/** Digits only, keeping one leading `+` if the person typed an international number. */
export function phoneDigits(text: string): string {
  const latin = toLatinDigits(text).trim();
  const digits = latin.replace(/[^0-9]/g, '');
  return latin.startsWith('+') ? `+${digits}` : digits;
}

/** `01012345678` → `0101 234 5678`; `+201012345678` → `+20 101 234 5678`. */
export function maskPhone(raw: string): string {
  if (!raw) return '';
  if (raw.startsWith('+')) {
    const digits = raw.slice(1);
    return `+${digits.replace(/(\d{3})(?=\d)/g, '$1 ').trim()}`;
  }
  if (raw.length <= 4) return raw;
  if (raw.length <= 7) return `${raw.slice(0, 4)} ${raw.slice(4)}`;
  return `${raw.slice(0, 4)} ${raw.slice(4, 7)} ${raw.slice(7, 11)}`;
}

export function PhoneField({
  label,
  value,
  onChange,
  required = false,
  help,
  error,
  disabled = false,
  id,
  name,
}: PhoneFieldProps) {
  const inputId = id ?? name;
  const [focused, setFocused] = useState(false);
  const digits = phoneDigits(value);
  const shown = focused ? digits : maskPhone(digits);
  const international = digits.startsWith('+');

  return (
    <FieldShell
      htmlFor={inputId}
      label={label}
      required={required}
      help={help ?? t.form.helpPhone}
      error={error}
    >
      <div className={fieldBoxClass(error)}>
        <span className="inline-flex h-full shrink-0 items-center border-e border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-500 whitespace-nowrap">
          {international ? t.form.international : t.form.countryEgypt}
        </span>
        <input
          id={inputId}
          name={name}
          type="tel"
          inputMode="tel"
          dir="ltr"
          autoComplete="tel"
          value={shown}
          disabled={disabled}
          aria-required={required || undefined}
          aria-invalid={error ? true : undefined}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={(event) => onChange(phoneDigits(event.target.value))}
          placeholder="0101 234 5678"
          className="h-full min-w-0 flex-1 bg-transparent px-3 text-start text-sm text-slate-900 placeholder:text-slate-300 focus:outline-none disabled:bg-slate-50 disabled:text-slate-400"
        />
      </div>
    </FieldShell>
  );
}
