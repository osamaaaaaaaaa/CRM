import { fillTemplate } from './template';
import { getLang } from '../i18n';

/**
 * Counted nouns, in one place.
 *
 * Arabic does not have one plural: one is singular, two has its own form, three to ten take the
 * plural, and eleven and up go back to the singular. The words themselves live in `i18n/ar.ts`;
 * this picks which of the four the count calls for and fills the number in.
 *
 * English has two forms, and the English dictionary fills the three plural slots with the plural
 * word, so a count of one takes `one` and everything else takes `few`.
 */
export interface CountForms {
  one: string;
  two: string;
  few: string;
  many: string;
}

export function countPhrase(count: number, forms: CountForms): string {
  const safe = Number.isFinite(count) ? Math.max(0, Math.trunc(count)) : 0;
  if (getLang() === 'en') {
    return safe === 1 ? forms.one : fillTemplate(forms.few, { count: safe });
  }
  if (safe === 1) return forms.one;
  if (safe === 2) return forms.two;
  if (safe >= 3 && safe <= 10) return fillTemplate(forms.few, { count: safe });
  return fillTemplate(forms.many, { count: safe });
}
