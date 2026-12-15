import { describe, expect, it } from 'vitest';
import { buildWhatsAppLink, isUsableWhatsAppNumber, resolveWhatsAppPhone } from './link';

describe('resolveWhatsAppPhone', () => {
  it('turns every shape of an Egyptian mobile into the same E.164 number', () => {
    for (const raw of [
      '01012345678',
      '1012345678',
      '00201012345678',
      '+201012345678',
      '+20 101 234 5678',
      '0101-234-5678',
    ]) {
      expect(resolveWhatsAppPhone([raw])).toEqual({ ok: true, phone: '+201012345678' });
    }
  });

  it('reads Arabic-Indic digits', () => {
    expect(
      resolveWhatsAppPhone(['\u0660\u0661\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668'])
    ).toEqual({
      ok: true,
      phone: '+201012345678',
    });
  });

  it('takes the first usable number in the order the page ranked them', () => {
    expect(resolveWhatsAppPhone([null, '', '01234567890', '01012345678'])).toEqual({
      ok: true,
      phone: '+201234567890',
    });
  });

  it('falls through a landline to a mobile that follows it', () => {
    expect(resolveWhatsAppPhone(['+20223456789', '01012345678'])).toEqual({
      ok: true,
      phone: '+201012345678',
    });
  });

  it('says there is no number at all', () => {
    expect(resolveWhatsAppPhone([null, undefined, '  '])).toEqual({
      ok: false,
      phone: null,
      reason: 'missing_phone',
    });
  });

  it('says a value that is not a phone is invalid', () => {
    expect(resolveWhatsAppPhone(['not-a-phone'])).toEqual({
      ok: false,
      phone: null,
      reason: 'invalid_phone',
    });
  });

  it('says an Egyptian landline is not a mobile', () => {
    expect(resolveWhatsAppPhone(['+20223456789'])).toEqual({
      ok: false,
      phone: null,
      reason: 'not_mobile',
    });
  });

  it('accepts a number outside Egypt as it comes', () => {
    expect(resolveWhatsAppPhone(['+14155552671'])).toEqual({ ok: true, phone: '+14155552671' });
    expect(isUsableWhatsAppNumber('+14155552671')).toBe(true);
  });
});

describe('buildWhatsAppLink', () => {
  it('builds the click-to-chat link with the message prefilled', () => {
    const result = buildWhatsAppLink({ phones: ['01012345678'], message: 'Hello there' });
    expect(result).toEqual({
      ok: true,
      phone: '+201012345678',
      url: 'https://wa.me/201012345678?text=Hello%20there',
    });
  });

  it('percent-encodes a non-ASCII message and its line breaks', () => {
    const result = buildWhatsAppLink({ phones: ['01012345678'], message: 'caf\u00e9\n& more' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.url.startsWith('https://wa.me/201012345678?text=')).toBe(true);
    const text = decodeURIComponent(result.url.split('text=')[1] ?? '');
    expect(text).toBe('caf\u00e9\n& more');
  });

  it('trims the message before it goes out', () => {
    const result = buildWhatsAppLink({ phones: ['01012345678'], message: '  ok  ' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.url).toBe('https://wa.me/201012345678?text=ok');
  });

  it('refuses an empty message', () => {
    expect(buildWhatsAppLink({ phones: ['01012345678'], message: '   ' })).toEqual({
      ok: false,
      reason: 'empty_message',
    });
  });

  it('refuses to build a link without a usable number', () => {
    expect(buildWhatsAppLink({ phones: [], message: 'hi' })).toEqual({
      ok: false,
      reason: 'missing_phone',
    });
    expect(buildWhatsAppLink({ phones: ['+20223456789'], message: 'hi' })).toEqual({
      ok: false,
      reason: 'not_mobile',
    });
  });
});
