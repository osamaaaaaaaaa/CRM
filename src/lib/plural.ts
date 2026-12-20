import { fillTemplate } from './template';

/**
 * Arabic counts, in one place.
 *
 * A number in front of a noun is not one noun: one is singular, two has its own form, three to
 * ten take the plural, and eleven and up go back to the singular. The words themselves live in
 * `i18n/ar.ts`; this picks which of the four the count calls for and fills the number in.
 */
export interface CountForms {
  one: string;
  two: string;
  few: string;
  many: string;
}

export function countPhrase(count: number, forms: CountForms): string {
  const safe = Number.isFinite(count) ? Math.max(0, Math.trunc(count)) : 0;
  if (safe === 1) return forms.one;
  if (safe === 2) return forms.two;
  if (safe >= 3 && safe <= 10) return fillTemplate(forms.few, { count: safe });
  return fillTemplate(forms.many, { count: safe });
}
