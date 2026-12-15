import { normalizePhone } from '../../lib/normalize';

/**
 * Click-to-chat links (`https://wa.me/<digits>?text=...`), which open the
 * WhatsApp app on a phone and WhatsApp Web on a desktop, with no Meta Business
 * account, no API and no template approval. The number is normalised by the
 * same helper the leads importer uses, so `01012345678`, `1012345678`,
 * `00201012345678` and `+201012345678` all become `+201012345678`.
 */

export type WhatsAppLinkReason = 'missing_phone' | 'invalid_phone' | 'not_mobile' | 'empty_message';

export type WhatsAppPhoneReason = Exclude<WhatsAppLinkReason, 'empty_message'>;

export type WhatsAppPhoneResult =
  | { ok: true; phone: string }
  | { ok: false; phone: null; reason: Exclude<WhatsAppPhoneReason, 'ok'> };

export type WhatsAppLinkResult =
  { ok: true; url: string; phone: string } | { ok: false; reason: WhatsAppLinkReason };

/** An Egyptian mobile: 010, 011, 012 or 015 followed by eight digits. */
const EGYPT_MOBILE = /^\+201[0125]\d{8}$/;

/**
 * A landline cannot receive a WhatsApp message, and an Egyptian number that is
 * not a mobile is refused with its own reason so the UI can say what to fix.
 * Numbers outside Egypt are taken as they come: they are the customer's own
 * country and this app does not model their mobile ranges.
 */
export function isUsableWhatsAppNumber(e164: string): boolean {
  if (e164.startsWith('+20')) return EGYPT_MOBILE.test(e164);
  return true;
}

/**
 * The first candidate that is a usable WhatsApp number, in the order the page
 * ranked them. When none works, the reason says whether there was no number at
 * all, a number that is not a phone, or a phone that is not a mobile.
 */
export function resolveWhatsAppPhone(
  candidates: Array<string | null | undefined>
): WhatsAppPhoneResult {
  let sawValue = false;
  let sawNumber = false;

  for (const candidate of candidates) {
    const raw = typeof candidate === 'string' ? candidate.trim() : '';
    if (!raw) continue;
    sawValue = true;

    const e164 = normalizePhone(raw);
    if (!e164) continue;
    sawNumber = true;

    if (isUsableWhatsAppNumber(e164)) return { ok: true, phone: e164 };
  }

  if (!sawValue) return { ok: false, phone: null, reason: 'missing_phone' };
  return { ok: false, phone: null, reason: sawNumber ? 'not_mobile' : 'invalid_phone' };
}

export function buildWhatsAppLink(input: {
  phones: Array<string | null | undefined>;
  message: string;
}): WhatsAppLinkResult {
  const message = input.message.trim();
  if (!message) return { ok: false, reason: 'empty_message' };

  const resolved = resolveWhatsAppPhone(input.phones);
  if (!resolved.ok) return { ok: false, reason: resolved.reason };

  const digits = resolved.phone.replace(/[^0-9]/g, '');
  return {
    ok: true,
    url: `https://wa.me/${digits}?text=${encodeURIComponent(message)}`,
    phone: resolved.phone,
  };
}
