/**
 * Normalisers shared by the leads importer: Arabic-Indic digits to Western,
 * whitespace and invisible-mark trimming, phones to an E.164-shaped value that
 * matches the `leads.phone` check constraint, emails, and EGP amounts to
 * integer piastres.
 */

const ARABIC_INDIC_DIGITS = '\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669';
const EXTENDED_ARABIC_INDIC_DIGITS = '\u06f0\u06f1\u06f2\u06f3\u06f4\u06f5\u06f6\u06f7\u06f8\u06f9';

/** Maps the Arabic-Indic digit blocks (U+0660-0669, U+06F0-06F9) to ASCII 0-9. */
export function toWesternDigits(value: string): string {
  let out = '';

  for (const char of value) {
    const arabicIndex = ARABIC_INDIC_DIGITS.indexOf(char);
    if (arabicIndex >= 0) {
      out += String(arabicIndex);
      continue;
    }
    const extendedIndex = EXTENDED_ARABIC_INDIC_DIGITS.indexOf(char);
    if (extendedIndex >= 0) {
      out += String(extendedIndex);
      continue;
    }
    out += char;
  }

  return out;
}

const INVISIBLE_MARKS = /[\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g;
const E164_LIKE = /^\+[1-9][0-9]{7,14}$/;
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Western digits, no invisible marks, single spaces, trimmed. */
export function normalizeText(value: unknown): string {
  if (value === null || value === undefined) return '';
  const raw = typeof value === 'string' ? value : String(value);
  return toWesternDigits(raw).replace(INVISIBLE_MARKS, ' ').replace(/\s+/g, ' ').trim();
}

export function normalizeEmail(value: unknown): string | null {
  const text = normalizeText(value).toLowerCase();
  if (!text) return null;
  return EMAIL_SHAPE.test(text) ? text : null;
}

/**
 * Returns a phone in the `+<digits>` shape the `leads.phone` constraint accepts,
 * or null when the value cannot be one. Local Egyptian numbers (`01…`, `1…`)
 * get the `+20` country code; anything already international is kept.
 */
export function normalizePhone(value: unknown, countryCode = '20'): string | null {
  const text = normalizeText(value);
  if (!text) return null;

  const explicitPlus = text.startsWith('+');
  let digits = text.replace(/[^0-9]/g, '');
  if (!digits) return null;

  if (digits.startsWith('00')) {
    digits = digits.replace(/^0+/, '');
  } else if (!explicitPlus) {
    if (digits.length === 11 && digits.startsWith('0')) {
      digits = `${countryCode}${digits.slice(1)}`;
    } else if (digits.length === 10 && digits.startsWith('1')) {
      digits = `${countryCode}${digits}`;
    }
  }

  const candidate = `+${digits}`;
  return E164_LIKE.test(candidate) ? candidate : null;
}

/** "1,500.50", Arabic-Indic "1500" or "1500 EGP" to 150050 piastres. Null when not a valid amount. */
export function parseAmountToMinor(value: unknown): number | null {
  const text = normalizeText(value);
  if (!text) return null;

  const cleaned = text.replace(/[^\d.,-]/g, '');
  if (!cleaned) return null;

  let numeric = cleaned;

  if (cleaned.includes(',') && cleaned.includes('.')) {
    numeric = cleaned.replace(/,/g, '');
  } else if (cleaned.includes(',')) {
    numeric = /^-?\d{1,3}(,\d{3})+$/.test(cleaned)
      ? cleaned.replace(/,/g, '')
      : cleaned.replace(/,/g, '.');
  } else if (/^-?\d{1,3}(\.\d{3})+$/.test(cleaned)) {
    numeric = cleaned.replace(/\./g, '');
  }

  const parsed = Number(numeric);
  if (!Number.isFinite(parsed) || parsed < 0) return null;

  return Math.round(parsed * 100);
}
