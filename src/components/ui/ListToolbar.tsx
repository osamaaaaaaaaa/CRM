import type { ReactNode } from 'react';
import { ar } from '../../i18n/ar';
import { SearchField } from './table/SearchField';

export interface ListToolbarProps {
  search: string;
  onSearch: (value: string) => void;
  searchPlaceholder: string;
  /** How many filters are on, so the button says what the list is hiding. */
  activeFilters: number;
  onOpenFilters: () => void;
  /** One more control at the end of the row, such as the sort direction. */
  trailing?: ReactNode;
  /** The sheet the button opens, drawn by the screen that owns the filters. */
  children?: ReactNode;
}

/**
 * The one row above a list: the search, the way into the filters, and whatever the screen
 * needs beside them.
 *
 * It sticks under the app bar, so it stays reachable however far the list is scrolled, and it
 * is never a scroll region of its own. The filters themselves live in a sheet: a row of
 * dropdowns on a phone is a row of full-width controls stacked on top of the data, which is
 * exactly the space this row is trying to give back.
 */
export function ListToolbar({
  search,
  onSearch,
  searchPlaceholder,
  activeFilters,
  onOpenFilters,
  trailing,
  children,
}: ListToolbarProps) {
  return (
    <div className="crm-card crm-list-toolbar rounded-xl p-2.5">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <SearchField value={search} onChange={onSearch} placeholder={searchPlaceholder} />
        </div>
        <button
          type="button"
          onClick={onOpenFilters}
          aria-label={ar.list.filtersLabel}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:text-slate-900"
        >
          {ar.list.filtersLabel}
          {activeFilters > 0 ? (
            <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-bold text-white tabular-nums">
              {activeFilters}
            </span>
          ) : null}
        </button>
        {trailing}
      </div>
      {children}
    </div>
  );
}
