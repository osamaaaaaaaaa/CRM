import { t } from '../../../i18n';
import { fillTemplate } from '../../../lib/template';
import { PAGE_SIZES, pageCount, pageWindow, rangeLabel, type PageSize } from '../../../lib/paging';
import { ChevronEndIcon, ChevronStartIcon } from '../Icons';
import { numberLocale } from '../../../lib/locale';

interface PagerProps {
  page: number;
  pageSize: PageSize;
  total: number;
  onPage: (page: number) => void;
  onPageSize: (size: PageSize) => void;
  disabled?: boolean;
}

const numberFormat = new Intl.NumberFormat(numberLocale());

/**
 * The row the bottom of every list carries: what is on screen, out of how many, and the two
 * controls that move between pages. The total is the server's count for the current
 * filters, never the length of the loaded page.
 */
export function Pager({ page, pageSize, total, onPage, onPageSize, disabled = false }: PagerProps) {
  const pages = pageCount(total, pageSize);
  const { from, to } = rangeLabel(page, pageSize, total);
  const window = pageWindow(page, pages);

  return (
    <nav
      aria-label={t.list.pageOf}
      className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50/60 px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-4"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="text-xs font-medium text-slate-600 tabular-nums">
          {total === 0
            ? t.list.rangeLineEmpty
            : fillTemplate(t.list.rangeLine, {
                from: numberFormat.format(from),
                to: numberFormat.format(to),
                total: numberFormat.format(total),
              })}
        </p>
        <label className="inline-flex items-center gap-1.5 text-xs text-slate-500">
          <span>{t.list.rowsPerPage}</span>
          <select
            value={pageSize}
            disabled={disabled}
            onChange={(event) => onPageSize(Number(event.target.value) as PageSize)}
            className="h-7 cursor-pointer rounded-md border border-slate-200 bg-white px-1.5 text-xs font-medium text-slate-700 tabular-nums focus:border-blue-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
          >
            {PAGE_SIZES.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex items-center justify-between gap-1.5 sm:justify-end">
        <button
          type="button"
          onClick={() => onPage(page - 1)}
          disabled={disabled || page <= 1}
          aria-label={t.list.previous}
          className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-slate-200 bg-white px-2 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronStartIcon className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">{t.list.previous}</span>
        </button>

        <ul className="hidden items-center gap-1 sm:flex">
          {window.map((entry, index) =>
            entry === null ? (
              <li key={`gap-${index}`} className="px-1 text-xs text-slate-400">
                …
              </li>
            ) : (
              <li key={entry}>
                <button
                  type="button"
                  onClick={() => onPage(entry)}
                  disabled={disabled}
                  aria-current={entry === page ? 'page' : undefined}
                  className={`h-7 min-w-7 cursor-pointer rounded-md border px-1.5 text-xs font-semibold tabular-nums transition-colors ${
                    entry === page
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
                  } disabled:cursor-not-allowed disabled:opacity-40`}
                >
                  {entry}
                </button>
              </li>
            )
          )}
        </ul>

        <p className="text-xs text-slate-500 tabular-nums sm:hidden">
          {fillTemplate(t.list.pageOf, { page, pages })}
        </p>

        <button
          type="button"
          onClick={() => onPage(page + 1)}
          disabled={disabled || page >= pages}
          aria-label={t.list.next}
          className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-slate-200 bg-white px-2 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span className="hidden sm:inline">{t.list.next}</span>
          <ChevronEndIcon className="h-3.5 w-3.5" />
        </button>
      </div>
    </nav>
  );
}
