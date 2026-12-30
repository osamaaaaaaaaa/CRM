import { useState } from 'react';
import { t } from '../../i18n';
import { FieldShell, fieldBoxClass } from './Field';

/**
 * Money, typed as money.
 *
 * The field owns the separators: the caller hands in a plain string (`1234.5`) and gets a plain
 * string back, so nothing downstream parses a formatted value. What the person types is cleaned
 * as they type (Arabic-Indic digits folded to Latin, anything that is not a digit or one decimal
 * point dropped, at most two decimals), then drawn back grouped, so a value cannot be read as
 * ten times what it is.
 */
interface MoneyFieldProps {
  label: string;
  /** A plain amount, or an empty string. No separators, no currency. */
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  help?: string;
  error?: string;
  disabled?: boolean;
  readOnly?: boolean;
  id?: string;
  name?: string;
  /** The unit chip at the trailing edge. Defaults to the app's currency suffix. */
  suffix?: string;
}

/** Arabic-Indic digits, written as escapes so no Arabic literal sits outside the dictionary. */
const ARABIC_DIGITS = '\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669';

function toLatinDigits(text: string): string {
  return text.replace(/[\u0660-\u0669]/g, (d) => String(ARABIC_DIGITS.indexOf(d)));
}

/** Everything a person might paste, reduced to digits and at most one decimal point. */
export function sanitizeAmount(text: string): string {
  const latin = toLatinDigits(text)
    .replace(/,/g, '')
    .replace(/[^0-9.]/g, '');
  const [whole = '', ...rest] = latin.split('.');
  const decimals = rest.join('').slice(0, 2);
  const trimmedWhole = whole.replace(/^0+(?=\d)/, '');
  return rest.length > 0 ? `${trimmedWhole}.${decimals}` : trimmedWhole;
}

/** `1234567.5` → `1,234,567.5`, so the number reads at a glance. */
export function groupAmount(plain: string): string {
  if (!plain) return '';
  const [whole = '', decimals] = plain.split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return decimals === undefined ? grouped : `${grouped}.${decimals}`;
}

export function MoneyField({
  label,
  value,
  onChange,
  required = false,
  help,
  error,
  disabled = false,
  readOnly = false,
  id,
  name,
  suffix = t.common.egpUnit,
}: MoneyFieldProps) {
  const inputId = id ?? name;
  const [focused, setFocused] = useState(false);
  const shown = focused ? value : groupAmount(value);

  return (
    <FieldShell
      htmlFor={inputId}
      label={label}
      required={required}
      help={help ?? t.form.helpMoney}
      error={error}
    >
      <div className={fieldBoxClass(error)}>
        <input
          id={inputId}
          name={name}
          type="text"
          inputMode="decimal"
          dir="ltr"
          autoComplete="off"
          value={shown}
          disabled={disabled}
          readOnly={readOnly}
          aria-required={required || undefined}
          aria-invalid={error ? true : undefined}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={(event) => onChange(sanitizeAmount(event.target.value))}
          placeholder="0.00"
          className="h-full min-w-0 flex-1 bg-transparent px-3 text-start text-sm text-slate-900 placeholder:text-slate-300 focus:outline-none disabled:bg-slate-50 disabled:text-slate-400 read-only:bg-slate-50"
        />
        <span className="inline-flex h-full shrink-0 items-center border-s border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-500 whitespace-nowrap">
          {suffix}
        </span>
      </div>
    </FieldShell>
  );
}
