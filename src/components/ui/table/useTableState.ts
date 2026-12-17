import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  DEFAULT_PAGE_SIZE,
  clampPage,
  isPageSize,
  type PageSize,
  type SortDir,
} from '../../../lib/paging';

export interface TableStateOptions {
  /** Server column the list is ordered by when the URL says nothing. */
  defaultSort: string;
  defaultDir?: SortDir;
  defaultPageSize?: PageSize;
  /** Filter names this screen reads from and writes to the URL. */
  filterKeys?: readonly string[];
}

export interface TableState {
  page: number;
  pageSize: PageSize;
  sort: string;
  dir: SortDir;
  search: string;
  filters: Record<string, string>;
  searchInput: string;
  isFiltered: boolean;
  setSearchInput: (value: string) => void;
  setPage: (page: number) => void;
  setPageSize: (size: PageSize) => void;
  setSort: (sortKey: string) => void;
  setFilter: (key: string, value: string) => void;
  clearFilters: () => void;
}

/**
 * Page, size, sort, search and filters for one list, kept in the URL.
 *
 * In the URL because the same state has two other callers: a detail screen's «عرض الكل»
 * link arrives with the filter already set (`/visits?project=…`), and the browser's back
 * button has to return to the page the person was on instead of page one.
 */
export function useTableState(options: TableStateOptions): TableState {
  const [params, setParams] = useSearchParams();
  const filterKeys = useMemo(() => options.filterKeys ?? [], [options.filterKeys]);
  const defaultPageSize = options.defaultPageSize ?? DEFAULT_PAGE_SIZE;

  const page = Math.max(1, Number(params.get('page') ?? 1) || 1);
  const rawSize = Number(params.get('size') ?? defaultPageSize);
  const pageSize = isPageSize(rawSize) ? rawSize : defaultPageSize;
  const sort = params.get('sort') ?? options.defaultSort;
  const dir: SortDir =
    params.get('dir') === 'asc'
      ? 'asc'
      : params.get('dir') === 'desc'
        ? 'desc'
        : (options.defaultDir ?? 'desc');
  const search = params.get('q') ?? '';

  const filters = useMemo(() => {
    const next: Record<string, string> = {};
    for (const key of filterKeys) next[key] = params.get(key) ?? '';
    return next;
  }, [filterKeys, params]);

  const update = useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(params);
      for (const [key, value] of Object.entries(patch)) {
        if (value === null || value === '') next.delete(key);
        else next.set(key, value);
      }
      setParams(next, { replace: true });
    },
    [params, setParams]
  );

  const [searchInput, setSearchInput] = useState(search);
  const committed = useRef(search);

  // A link (or the back button) can change the term under the input.
  useEffect(() => {
    if (search !== committed.current) {
      committed.current = search;
      setSearchInput(search);
    }
  }, [search]);

  useEffect(() => {
    if (searchInput === committed.current) return;
    const handle = setTimeout(() => {
      committed.current = searchInput;
      update({ q: searchInput.trim() || null, page: null });
    }, 350);
    return () => clearTimeout(handle);
  }, [searchInput, update]);

  const setPage = useCallback(
    (next: number) => update({ page: next <= 1 ? null : String(next) }),
    [update]
  );

  const setPageSize = useCallback(
    (next: PageSize) =>
      update({ size: next === defaultPageSize ? null : String(next), page: null }),
    [update, defaultPageSize]
  );

  const setSort = useCallback(
    (sortKey: string) => {
      if (sortKey === sort) {
        update({ dir: dir === 'asc' ? 'desc' : 'asc', page: null });
      } else {
        update({ sort: sortKey === options.defaultSort ? null : sortKey, dir: null, page: null });
      }
    },
    [sort, dir, update, options.defaultSort]
  );

  const setFilter = useCallback(
    (key: string, value: string) => update({ [key]: value || null, page: null }),
    [update]
  );

  const clearFilters = useCallback(() => {
    const patch: Record<string, string | null> = { q: null, page: null };
    for (const key of filterKeys) patch[key] = null;
    update(patch);
  }, [filterKeys, update]);

  return {
    page,
    pageSize,
    sort,
    dir,
    search,
    filters,
    searchInput,
    isFiltered: search.trim() !== '' || Object.values(filters).some((value) => value !== ''),
    setSearchInput,
    setPage,
    setPageSize,
    setSort,
    setFilter,
    clearFilters,
  };
}

/**
 * Keeps the page number inside the list that came back. Deleting the last row of the last
 * page, or filtering down to one page while on page nine, would otherwise leave the screen
 * on an empty page that looks like a broken list.
 */
export function usePageClamp(
  page: number,
  total: number,
  pageSize: number,
  setPage: (page: number) => void,
  ready: boolean
): number {
  useEffect(() => {
    if (!ready) return;
    const next = clampPage(page, total, pageSize);
    if (next !== page) setPage(next);
  }, [page, total, pageSize, setPage, ready]);
  return clampPage(page, total, pageSize);
}
