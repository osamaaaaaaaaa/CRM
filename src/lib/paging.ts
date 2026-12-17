/**
 * Paging maths for every server-paginated list.
 *
 * The list screens used to fetch a capped slice and filter it in the browser, so a table
 * with a thousand rows showed the first two hundred and searched inside those. The numbers
 * below are what turns a page number into a PostgREST `range`, and the only place that
 * arithmetic is written, so a page and its pager can never disagree about the boundaries.
 */

export const PAGE_SIZES = [25, 50, 100] as const;
export type PageSize = (typeof PAGE_SIZES)[number];
export const DEFAULT_PAGE_SIZE: PageSize = 25;

export type SortDir = 'asc' | 'desc';

/** One page of rows plus the total the server counted for the same filters. */
export interface Page<T> {
  rows: T[];
  total: number;
}

export function isPageSize(value: number): value is PageSize {
  return (PAGE_SIZES as readonly number[]).includes(value);
}

export function rangeFor(page: number, pageSize: number): { from: number; to: number } {
  const safePage = Math.max(1, Math.floor(page) || 1);
  const from = (safePage - 1) * pageSize;
  return { from, to: from + pageSize - 1 };
}

export function pageCount(total: number, pageSize: number): number {
  if (pageSize <= 0) return 1;
  return Math.max(1, Math.ceil(Math.max(0, total) / pageSize));
}

export function clampPage(page: number, total: number, pageSize: number): number {
  const pages = pageCount(total, pageSize);
  return Math.min(Math.max(1, Math.floor(page) || 1), pages);
}

/** The first and last row number shown on the page, 0/0 when the list is empty. */
export function rangeLabel(
  page: number,
  pageSize: number,
  total: number
): { from: number; to: number } {
  if (total <= 0) return { from: 0, to: 0 };
  const from = (Math.max(1, page) - 1) * pageSize + 1;
  return { from, to: Math.min(total, from + pageSize - 1) };
}

/** Page numbers to draw, with `null` where the pager collapses a gap. */
export function pageWindow(page: number, pages: number, size = 5): Array<number | null> {
  if (pages <= size + 2) return Array.from({ length: pages }, (_, i) => i + 1);
  const half = Math.floor(size / 2);
  let start = Math.max(2, page - half);
  const end = Math.min(pages - 1, start + size - 1);
  start = Math.max(2, end - size + 1);
  const window: Array<number | null> = [1];
  if (start > 2) window.push(null);
  for (let i = start; i <= end; i++) window.push(i);
  if (end < pages - 1) window.push(null);
  window.push(pages);
  return window;
}

/**
 * Strips the characters PostgREST reads as filter grammar (`,` separates the branches of an
 * `or`, `()` group them) so a search term typed by a person can never change the shape of
 * the query, and caps the length so a pasted paragraph is not sent as a filter.
 */
export function sanitizeSearch(term: string): string {
  return term
    .replace(/[,()*%"\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

/** `ilike` pattern for a search term. */
export function likeTerm(term: string): string {
  return `%${sanitizeSearch(term)}%`;
}

/** The `or=(...)` body that searches several columns for the same term. */
export function orSearch(columns: readonly string[], term: string): string {
  const pattern = likeTerm(term);
  return columns.map((column) => `${column}.ilike.${pattern}`).join(',');
}
