import { useSyncExternalStore } from 'react';
import { getLang, subscribeLang, type Lang } from './index';

/** The current language, and a re-render whenever it changes. */
export function useLang(): Lang {
  return useSyncExternalStore(subscribeLang, getLang, getLang);
}
