import { ar } from '../../../i18n/ar';
import { SearchIcon } from '../Icons';

interface SearchFieldProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  label?: string;
  className?: string;
}

/**
 * The search box every list uses. It writes to the list's URL state, and the request it
 * triggers is the server's search, not a filter over the rows already on screen.
 */
export function SearchField({
  value,
  onChange,
  placeholder,
  label,
  className = '',
}: SearchFieldProps) {
  return (
    <div className={`relative ${className}`}>
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder ?? ar.common.searchPlaceholder}
        aria-label={label ?? ar.list.searchLabel}
        className="h-8 w-full rounded-md border border-slate-200 bg-slate-50/70 pe-3 ps-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
      />
      <SearchIcon className="pointer-events-none absolute start-2.5 top-2 h-4 w-4 text-slate-400" />
    </div>
  );
}
