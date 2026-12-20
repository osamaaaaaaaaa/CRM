import type { ReactNode } from 'react';
import { ar } from '../../../i18n/ar';
import { fillTemplate } from '../../../lib/template';
import type { SortDir } from '../../../lib/paging';
import { EmptyState, ErrorState } from '../StateView';
import { SortIcon } from '../Icons';

export interface Column<T> {
  /** Stable key for React. */
  key: string;
  header: string;
  /** The server column to sort by. A column without it is not sortable. */
  sortKey?: string;
  align?: 'start' | 'end';
  cell: (row: T) => ReactNode;
  /** Extra classes for both the header cell and the body cells. */
  className?: string;
  /** Hide this column below a breakpoint so the table never needs a horizontal scroll. */
  hideBelow?: 'sm' | 'md' | 'lg';
}

export interface DataTableProps<T> {
  columns: Array<Column<T>>;
  rows: T[];
  total: number;
  isLoading: boolean;
  isFetching?: boolean;
  isError?: boolean;
  errorMessage?: string;
  onRetry?: () => void;
  emptyMessage: string;
  /** True when a search term or a filter is narrowing the list. */
  isFiltered?: boolean;
  rowKey: (row: T) => string;
  sort: string;
  dir: SortDir;
  onSort: (sortKey: string) => void;
  /** Mobile rendering for one row. Defaults to a label/value card built from the columns. */
  renderCard?: (row: T) => ReactNode;
  onRowClick?: (row: T) => void;
  /** A row to mark and put in view, for a deep link that names one record. */
  highlightRowKey?: string;
  /** The pager, drawn as the last row of the same card. */
  footer?: ReactNode;
}

const HIDE_BELOW: Record<NonNullable<Column<unknown>['hideBelow']>, string> = {
  sm: 'hidden sm:table-cell',
  md: 'hidden md:table-cell',
  lg: 'hidden lg:table-cell',
};

/**
 * The one table every list screen draws.
 *
 * Two things it guarantees, because the old tables did neither: the header stays put while
 * the page scrolls (the page is the only scroll container, so the header sticks under the
 * app bar instead of inside a second scroll box), and below `md` the same rows are cards,
 * so a seven-column table never needs a horizontal scroll at 320px.
 */
export function DataTable<T>({
  columns,
  rows,
  total,
  isLoading,
  isFetching = false,
  isError = false,
  errorMessage,
  onRetry,
  emptyMessage,
  isFiltered = false,
  rowKey,
  sort,
  dir,
  onSort,
  renderCard,
  onRowClick,
  highlightRowKey,
  footer,
}: DataTableProps<T>) {
  if (isError) {
    return (
      <div className="crm-card rounded-xl">
        <ErrorState message={errorMessage} onRetry={onRetry} />
      </div>
    );
  }

  if (isLoading) {
    return <TableSkeleton columns={Math.min(columns.length, 5)} rows={6} />;
  }

  if (rows.length === 0) {
    return (
      <div className="crm-card rounded-xl">
        <EmptyState message={isFiltered ? ar.list.emptyFiltered : emptyMessage} />
      </div>
    );
  }

  const card = renderCard ?? ((row: T) => <DefaultCard row={row} columns={columns} />);

  return (
    <div className="crm-card rounded-xl">
      {isFetching ? (
        <div className="h-0.5 w-full overflow-hidden rounded-t-xl bg-blue-100">
          <div className="h-full w-1/3 animate-shimmer rounded-full bg-blue-500/60" />
        </div>
      ) : null}

      {/* Below md the rows are cards: one column of content, no sideways scroll. */}
      <ul className="divide-y divide-slate-100 md:hidden">
        {rows.map((row) => {
          const highlight = highlightRowKey !== undefined && rowKey(row) === highlightRowKey;
          return (
            <li
              key={rowKey(row)}
              id={highlight ? `row-${rowKey(row)}` : undefined}
              className={`px-4 py-3.5 ${
                highlight ? 'bg-amber-50/60 ring-2 ring-amber-300 ring-inset' : ''
              }`}
            >
              {card(row)}
            </li>
          );
        })}
      </ul>

      <table className="hidden w-full text-sm md:table">
        <thead>
          <tr className="[&>th:first-child]:rounded-ss-xl [&>th:last-child]:rounded-se-xl">
            {columns.map((column) => {
              const active = column.sortKey !== undefined && sort === column.sortKey;
              return (
                <th
                  key={column.key}
                  scope="col"
                  aria-sort={active ? (dir === 'asc' ? 'ascending' : 'descending') : undefined}
                  className={[
                    'sticky top-15 z-20 border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-500',
                    column.align === 'end' ? 'text-end' : 'text-start',
                    column.hideBelow ? HIDE_BELOW[column.hideBelow] : '',
                    column.className ?? '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  {column.sortKey ? (
                    <button
                      type="button"
                      onClick={() => onSort(column.sortKey as string)}
                      title={fillTemplate(
                        active && dir === 'asc' ? ar.list.sortDescending : ar.list.sortAscending,
                        { column: column.header }
                      )}
                      className={`inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-sm transition-colors hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-blue-500/30 focus-visible:outline-none ${
                        active ? 'text-blue-700' : ''
                      }`}
                    >
                      <span>{column.header}</span>
                      <SortIcon active={active} dir={dir} />
                    </button>
                  ) : (
                    <span className="whitespace-nowrap">{column.header}</span>
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className={`divide-y divide-slate-100 ${isFetching ? 'opacity-60' : ''}`}>
          {rows.map((row) => {
            const highlight = highlightRowKey !== undefined && rowKey(row) === highlightRowKey;
            return (
              <tr
                key={rowKey(row)}
                id={highlight ? `row-${rowKey(row)}` : undefined}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={`transition-colors hover:bg-blue-50/35 ${
                  highlight ? 'bg-amber-50/60 ring-2 ring-amber-300 ring-inset' : ''
                } ${onRowClick ? 'cursor-pointer' : ''}`}
              >
                {columns.map((column) => (
                  <td
                    key={column.key}
                    className={[
                      'px-4 py-3 align-middle',
                      column.align === 'end' ? 'text-end' : 'text-start',
                      column.hideBelow ? HIDE_BELOW[column.hideBelow] : '',
                      column.className ?? '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  >
                    {column.cell(row)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>

      <p className="sr-only">{fillTemplate(ar.list.recordCount, { count: total })}</p>
      {footer}
    </div>
  );
}

function DefaultCard<T>({ row, columns }: { row: T; columns: Array<Column<T>> }) {
  const [first, ...rest] = columns;
  const detail = rest.filter((column) => !column.hideBelow);
  if (!first) return null;
  return (
    <div className="space-y-2">
      <div className="text-sm font-semibold text-slate-900">{first.cell(row)}</div>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5">
        {detail.map((column) => (
          <div key={column.key} className="min-w-0">
            <dt className="text-[11px] text-slate-400">{column.header}</dt>
            <dd className="truncate text-xs text-slate-700">{column.cell(row)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function TableSkeleton({ columns, rows }: { columns: number; rows: number }) {
  return (
    <div className="crm-card overflow-hidden rounded-xl" aria-busy="true">
      <div className="flex items-center gap-4 border-b border-slate-200 bg-slate-50 px-4 py-3">
        {Array.from({ length: columns }).map((_, index) => (
          <div key={index} className="h-3 flex-1 animate-shimmer rounded" />
        ))}
      </div>
      <div className="divide-y divide-slate-100">
        {Array.from({ length: rows }).map((_, rowIndex) => (
          <div key={rowIndex} className="flex items-center gap-4 px-4 py-3.5">
            {Array.from({ length: columns }).map((_, index) => (
              <div key={index} className="h-3.5 flex-1 animate-shimmer rounded" />
            ))}
          </div>
        ))}
      </div>
      <p className="px-4 pb-3 text-xs text-slate-400">{ar.list.loadingRows}</p>
    </div>
  );
}
