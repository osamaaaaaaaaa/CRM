import { getLang } from '../i18n';

/**
 * Which locale reads and writes numbers, dates and money.
 *
 * Arabic keeps the shape the office already knows: Arabic-Indic digits and Arabic month names.
 * English reads with Latin digits and English month names, in the same Cairo timezone.
 */
export function locale(): string {
  return getLang() === 'ar' ? 'ar-EG' : 'en-GB';
}

/** For counts and codes that are already read left to right in both languages. */
export function numberLocale(): string {
  return getLang() === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB';
}

/** For digits that sit inside a sentence: Arabic-Indic in Arabic, Latin in English. */
export function sentenceNumberLocale(): string {
  return getLang() === 'ar' ? 'ar-EG' : 'en-GB';
}
