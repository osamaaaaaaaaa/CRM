import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ar } from '../../../i18n/ar';
import { fillTemplate } from '../../../lib/template';
import { ChevronEndIcon } from '../Icons';

interface PreviewCardProps {
  title: string;
  /** Rows that match on the server, not the rows this card loaded. */
  total: number | null | undefined;
  shown: number;
  isLoading: boolean;
  isError?: boolean;
  onRetry?: () => void;
  /** The full list, already filtered to this record. */
  seeAllHref: string;
  emptyMessage?: string;
  children: ReactNode;
}

/**
 * A related list inside a detail screen: a short preview with the real total and one link
 * to the full, filtered list.
 *
 * A detail screen never draws an unbounded list. The project page used to render every
 * visit of a project, which is how a thousand upcoming visits ended up between the header
 * and the past ones.
 */
export function PreviewCard({
  title,
  total,
  shown,
  isLoading,
  isError = false,
  onRetry,
  seeAllHref,
  emptyMessage,
  children,
}: PreviewCardProps) {
  const count = total ?? 0;
  return (
    <section className="crm-card rounded-xl">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-bold text-slate-900">{title}</h3>
          {total === null || total === undefined ? null : (
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 tabular-nums">
              {fillTemplate(ar.list.recordCount, { count })}
            </span>
          )}
        </div>
        <Link
          to={seeAllHref}
          className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline"
        >
          {ar.list.showAll}
          <ChevronEndIcon className="h-3 w-3" />
        </Link>
      </div>

      {isLoading ? (
        <div className="space-y-2 p-4">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="h-9 animate-shimmer rounded-lg" />
          ))}
        </div>
      ) : isError ? (
        <div className="flex items-center justify-between gap-2 p-4">
          <p className="text-xs font-medium text-rose-600">{ar.errors.genericLoad}</p>
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className="cursor-pointer text-xs font-semibold text-blue-600 hover:underline"
            >
              {ar.errors.retry}
            </button>
          ) : null}
        </div>
      ) : shown === 0 ? (
        <p className="px-4 py-6 text-center text-xs text-slate-400">
          {emptyMessage ?? ar.list.previewEmpty}
        </p>
      ) : (
        children
      )}

      {count > shown ? (
        <p className="border-t border-slate-100 px-4 py-2 text-[11px] text-slate-400 tabular-nums">
          {fillTemplate(ar.list.previewNote, { shown, count })}
        </p>
      ) : null}
    </section>
  );
}
