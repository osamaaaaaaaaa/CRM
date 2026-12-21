import { ar } from './ar';
import { en, type Dict } from './en';

/**
 * One dictionary, two languages.
 *
 * `t` is a live binding, not a copy: when the language changes the binding is reassigned, so
 * every module that imports it reads the new dictionary on its next render without any of them
 * holding a stale reference. The Arabic dictionary stays the source of truth for the shape.
 */
export type Lang = 'ar' | 'en';

const DICTS: Record<Lang, Dict> = { ar: ar as unknown as Dict, en };

const STORAGE_KEY = 'rawafed.lang';

function readStoredLang(): Lang | null {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return value === 'ar' || value === 'en' ? value : null;
  } catch {
    return null;
  }
}

function browserPrefersEnglish(): boolean {
  try {
    const list = navigator.languages?.length ? navigator.languages : [navigator.language];
    return list.some((entry) => typeof entry === 'string' && entry.toLowerCase().startsWith('en'));
  } catch {
    return false;
  }
}

let current: Lang = readStoredLang() ?? (browserPrefersEnglish() ? 'en' : 'ar');

export let t: Dict = DICTS[current];

export function getLang(): Lang {
  return current;
}

export function textDirection(lang: Lang): 'rtl' | 'ltr' {
  return lang === 'ar' ? 'rtl' : 'ltr';
}

export function htmlLang(lang: Lang): string {
  return lang === 'ar' ? 'ar' : 'en';
}

const listeners = new Set<() => void>();

export function subscribeLang(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** `<html lang dir>` follows the choice, so the whole layout flips without a class anywhere. */
export function applyLangToDocument(): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.lang = htmlLang(current);
  root.dir = textDirection(current);
}

export function setLang(next: Lang, options: { reload?: boolean } = {}): void {
  if (next === current) return;
  current = next;
  t = DICTS[next];
  try {
    window.localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // A browser in private mode refuses storage; the choice still holds for this page.
  }
  applyLangToDocument();
  for (const listener of listeners) listener();
  if (options.reload && typeof window !== 'undefined') window.location.reload();
}

export function isLang(value: unknown): value is Lang {
  return value === 'ar' || value === 'en';
}

applyLangToDocument();
