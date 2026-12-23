import { forwardRef, type InputHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { FieldShell, fieldBoxClass } from './Field';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  suffix?: string;
  /** Draws the required marker and marks the control for assistive tech. */
  required?: boolean;
  /** One line of guidance under the field, replaced by the error when there is one. */
  help?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, error, id, suffix, className = '', required = false, help, ...props },
  ref
) {
  const inputId = id ?? props.name;

  return (
    <FieldShell
      htmlFor={inputId}
      label={label}
      required={required}
      help={help}
      error={error}
    >
      <div className={fieldBoxClass(error)}>
        <input
          ref={ref}
          id={inputId}
          aria-required={required || undefined}
          aria-invalid={error ? true : undefined}
          className={`h-full min-w-0 flex-1 bg-transparent px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:bg-slate-50 disabled:text-slate-400 ${className}`}
          {...props}
        />
        {suffix ? (
          <span className="inline-flex h-full shrink-0 items-center border-s border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-500 whitespace-nowrap">
            {suffix}
          </span>
        ) : null}
      </div>
    </FieldShell>
  );
});

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
  error?: string;
  required?: boolean;
  help?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, error, id, className = '', rows = 3, required = false, help, ...props },
  ref
) {
  const inputId = id ?? props.name;

  return (
    <FieldShell
      htmlFor={inputId}
      label={label}
      required={required}
      help={help}
      error={error}
    >
      <textarea
        ref={ref}
        id={inputId}
        rows={rows}
        aria-required={required || undefined}
        aria-invalid={error ? true : undefined}
        className={`w-full rounded-md border bg-white p-3 text-sm text-slate-900 shadow-2xs transition-all duration-150 placeholder:text-slate-400 focus:ring-3 focus:outline-none disabled:bg-slate-50 ${
          error
            ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/12'
            : 'border-slate-200 hover:border-slate-300 focus:border-blue-500 focus:ring-blue-500/12'
        } ${className}`}
        {...props}
      />
    </FieldShell>
  );
});
