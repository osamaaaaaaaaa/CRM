import { useEffect, useMemo, useRef, useState } from 'react';
import { t } from '../../i18n';
import { CheckIcon, ChevronDownIcon, SearchIcon } from './Icons';

export interface SelectOption {
  value: string;
  label: string;
  sublabel?: string;
  dotClass?: string;
}

interface SearchableSelectProps {
  label?: string;
  value: string;
  onChange: (nextValue: string) => void;
  options: readonly SelectOption[];
  placeholder?: string;
  size?: 'sm' | 'md';
  error?: string;
  disabled?: boolean;
  className?: string;
  /** Draws the required marker beside the label. */
  required?: boolean;
  /** One line of guidance under the control, replaced by the error when there is one. */
  help?: string;
}

export function SearchableSelect({
  label,
  value,
  onChange,
  options,
  placeholder = t.common.selectPlaceholder,
  size = 'md',
  error,
  disabled = false,
  className = '',
  required = false,
  help,
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const selected = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.sublabel ? opt.sublabel.toLowerCase().includes(q) : false)
    );
  }, [options, query]);

  useEffect(() => {
    if (!open) return;

    function handleClickOutside(event: MouseEvent) {
      // MouseEvent.target is EventTarget | null; contains() expects a DOM Node.
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      setTimeout(() => searchInputRef.current?.focus(), 0);
    }
  }, [open]);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {label ? (
        <div className="mb-1.5 flex items-baseline justify-between gap-2">
          <label className="block text-xs font-medium text-slate-700 text-start">
            {label}
            {required ? (
              <span className="ms-1 font-bold text-rose-600" aria-hidden="true">
                *
              </span>
            ) : null}
          </label>
        </div>
      ) : null}

      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          setQuery('');
          setOpen((prev) => !prev);
        }}
        aria-required={required || undefined}
        aria-invalid={error ? true : undefined}
        className={`flex w-full items-center justify-between gap-2 rounded-md border bg-white px-3 text-start shadow-2xs transition-all duration-150 focus:ring-3 focus:outline-none disabled:bg-slate-50 disabled:opacity-60 cursor-pointer ${
          error
            ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/12'
            : 'border-slate-200 hover:border-slate-300 focus:border-blue-500 focus:ring-blue-500/12'
        } ${size === 'sm' ? 'h-8 text-xs' : 'h-9 text-sm'}`}
      >
        <span className="flex items-center gap-2 min-w-0 truncate">
          {selected?.dotClass ? (
            <span className={`h-2 w-2 shrink-0 rounded-full ${selected.dotClass}`} />
          ) : null}
          <span
            className={selected ? 'text-slate-900 font-medium truncate' : 'text-slate-400 truncate'}
          >
            {selected ? selected.label : placeholder}
          </span>
        </span>
        <ChevronDownIcon
          className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-200 ${
            open ? 'rotate-180 text-blue-600' : ''
          }`}
        />
      </button>

      {open ? (
        <div className="animate-popover-in absolute z-40 mt-1.5 w-full min-w-[210px] rounded-lg border border-slate-200 bg-white p-1.5 shadow-xl shadow-slate-900/10">
          <div className="relative mb-1.5">
            <input
              ref={searchInputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.common.searchPlaceholder}
              className="h-8 w-full rounded-md border border-slate-200 bg-slate-50 ps-8 pe-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
            <SearchIcon className="pointer-events-none absolute start-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
          </div>

          <div className="max-h-52 overflow-y-auto space-y-0.5">
            {filtered.length === 0 ? (
              <p className="px-2.5 py-3 text-center text-xs text-slate-400">{t.common.noResults}</p>
            ) : (
              filtered.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <button
                    key={opt.value || '__empty__'}
                    type="button"
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-xs text-start transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-blue-50 text-blue-700 font-semibold'
                        : 'text-slate-700 hover:bg-slate-100/80'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      {opt.dotClass ? (
                        <span className={`h-2 w-2 shrink-0 rounded-full ${opt.dotClass}`} />
                      ) : null}
                      <span className="truncate">
                        {opt.label}
                        {opt.sublabel ? (
                          <span className="ms-1.5 text-[11px] text-slate-400">
                            ({opt.sublabel})
                          </span>
                        ) : null}
                      </span>
                    </span>
                    {isSelected ? (
                      <CheckIcon className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                    ) : null}
                  </button>
                );
              })
            )}
          </div>
        </div>
      ) : null}

      {error ? (
        <p className="mt-1 text-xs font-medium text-rose-600 text-start" role="alert">
          {error}
        </p>
      ) : help ? (
        <p className="mt-1 text-[11px] leading-relaxed text-slate-500 text-start">{help}</p>
      ) : null}
    </div>
  );
}
