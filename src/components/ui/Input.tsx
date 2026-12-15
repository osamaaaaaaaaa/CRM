import { forwardRef, type InputHTMLAttributes, type TextareaHTMLAttributes } from 'react';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  suffix?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, error, id, suffix, className = '', ...props },
  ref
) {
  const inputId = id ?? props.name;

  return (
    <div className="space-y-1.5">
      <label htmlFor={inputId} className="block text-xs font-medium text-slate-700 text-start">
        {label}
      </label>
      <div className="flex h-9 w-full items-center overflow-hidden rounded-md border border-slate-200 bg-white shadow-2xs transition-all duration-150 hover:border-slate-300 focus-within:border-indigo-500 focus-within:ring-3 focus-within:ring-indigo-500/12">
        <input
          ref={ref}
          id={inputId}
          className={`h-full min-w-0 flex-1 bg-transparent px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:bg-slate-50 disabled:text-slate-400 ${className}`}
          {...props}
        />
        {suffix ? (
          <span className="inline-flex h-full shrink-0 items-center border-s border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-500 whitespace-nowrap">
            {suffix}
          </span>
        ) : null}
      </div>
      {error ? <p className="text-xs text-rose-600 text-start">{error}</p> : null}
    </div>
  );
});

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
  error?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, error, id, className = '', rows = 3, ...props },
  ref
) {
  const inputId = id ?? props.name;

  return (
    <div className="space-y-1.5">
      <label htmlFor={inputId} className="block text-xs font-medium text-slate-700 text-start">
        {label}
      </label>
      <textarea
        ref={ref}
        id={inputId}
        rows={rows}
        className={`w-full rounded-md border border-slate-200 bg-white p-3 text-sm text-slate-900 shadow-2xs transition-all duration-150 placeholder:text-slate-400 hover:border-slate-300 focus:border-indigo-500 focus:ring-3 focus:ring-indigo-500/12 focus:outline-none disabled:bg-slate-50 ${className}`}
        {...props}
      />
      {error ? <p className="text-xs text-rose-600 text-start">{error}</p> : null}
    </div>
  );
});
