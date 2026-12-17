/**
 * One phone number in the three shapes the app needs.
 *
 * Stored: `+20…`, the shape the database checks accept and every WhatsApp link needs.
 * Typed: whatever the customer writes, which in Egypt is `01012345678`, `0101 234 5678`
 * or the same in Arabic-Indic digits.
 * Shown back in a form: the local shape, so the field reads the way the person wrote it
 * instead of handing his own number back to him in a format he does not use.
 */
import { normalizePhone } from './normalize';

const EGYPT = '20';

/** The value a phone field opens with: local for an Egyptian number, untouched otherwise. */
export function toPhoneInput(stored: string | null | undefined): string {
  if (!stored) return '';
  const text = stored.trim();
  const digits = text.replace(/[^0-9]/g, '');
  if (text.startsWith('+') && digits.startsWith(EGYPT) && digits.length === 12) {
    return `0${digits.slice(EGYPT.length)}`;
  }
  return text;
}

/** What the field holds, in the shape the database stores. Null when it is not a number. */
export function phoneFromInput(value: unknown): string | null {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text) return null;
  return normalizePhone(text);
}

/** True for a field left empty and for any number we can store, so the form can say which. */
export function isPhoneInput(value: unknown): boolean {
  const text = typeof value === 'string' ? value.trim() : '';
  return text === '' || normalizePhone(text) !== null;
}
