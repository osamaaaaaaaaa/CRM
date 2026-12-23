import type { ReactNode } from 'react';
import { t } from '../../i18n';

/**
 * The one field shell.
 *
 * Every control in a form draws the same four parts in the same order: the label, an optional
 * required marker, the control itself, and a line under it that is either the caller's help
 * text or the validation error. Keeping that in one place is what makes two forms look like
 * one product, and what makes "which fields are required" answerable without submitting.
 */
export interface FieldShellProps {
  /** The control's id, so the label points at it. */
  htmlFor?: string;
  label: string;
  /** Draws the required marker beside the label and marks the control for assistive tech. */
  required?: boolean;
  /** One line of guidance, shown until the field has an error to report instead. */
  help?: string;
  /** The caller's validation message. Its presence turns the marker and the border red. */
  error?: string;
  /** A short unit chip beside the label, such as the currency. */
  badge?: string;
  children: ReactNode;
}

export function FieldShell({
  htmlFor,
  label,
  required = false,
  help,
  error,
  badge,
  children,
}: FieldShellProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={htmlFor} className="block text-xs font-medium text-slate-700 text-start">
          {label}
          {required ? (
            <span className="ms-1 font-bold text-rose-600" aria-hidden="true">
              *
            </span>
          ) : null}
        </label>
        {badge ? (
          <span className="shrink-0 text-[11px] font-medium text-slate-400">{badge}</span>
        ) : null}
      </div>
      {children}
      {error ? (
        <p className="text-xs font-medium text-rose-600 text-start" role="alert">
          {error}
        </p>
      ) : help ? (
        <p className="text-[11px] leading-relaxed text-slate-500 text-start">{help}</p>
      ) : null}
    </div>
  );
}

/** The box a text-like control sits in, so the border, focus ring and error state never drift. */
export function fieldBoxClass(error?: string): string {
  const base =
    'flex h-9 w-full items-center overflow-hidden rounded-md border bg-white shadow-2xs transition-all duration-150 focus-within:ring-3';
  return error
    ? `${base} border-rose-300 focus-within:border-rose-500 focus-within:ring-rose-500/12`
    : `${base} border-slate-200 hover:border-slate-300 focus-within:border-blue-500 focus-within:ring-blue-500/12`;
}

/** The required marker's accessible text, for a control that carries `aria-required`. */
export const requiredHint = (required: boolean): string | undefined =>
  required ? t.form.required : undefined;
