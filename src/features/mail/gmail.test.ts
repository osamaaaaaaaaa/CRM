import { describe, expect, it } from 'vitest';
import {
  addressOf,
  base64UrlDecode,
  base64UrlEncode,
  buildMimeMessage,
  buildSearchQuery,
  decodeBase64UrlText,
  encodeUtf8,
  extractBody,
  htmlToText,
  normalizeEmail,
  parseMessage,
} from '../../../supabase/functions/mail/gmail';

const ARABIC = 'عرض سعر — رَوافد';

function decodeBase64Url(value: string): string {
  return new TextDecoder().decode(base64UrlDecode(value));
}

describe('base64url', () => {
  it('round-trips Arabic text through the url-safe alphabet', () => {
    const encoded = base64UrlEncode(encodeUtf8(ARABIC));
    expect(encoded).not.toContain('+');
    expect(encoded).not.toContain('/');
    expect(encoded).not.toContain('=');
    expect(decodeBase64UrlText(encoded)).toBe(ARABIC);
  });

  it('handles a value whose length is not a multiple of four', () => {
    expect(decodeBase64Url(base64UrlEncode(encodeUtf8('a')))).toBe('a');
    expect(decodeBase64Url('YQ')).toBe('a');
    expect(decodeBase64Url('YWI')).toBe('ab');
  });
});

describe('buildMimeMessage', () => {
  it('encodes an Arabic subject and keeps the body decodable', () => {
    const mime = buildMimeMessage(
      { to: 'customer@example.com', subject: ARABIC, body: 'أهلاً بيك' },
      new Date('2026-12-15T19:00:00Z')
    );
    const [headers = '', body = ''] = mime.split('\r\n\r\n');
    expect(headers).toContain('To: customer@example.com');
    expect(headers).toContain('Subject: =?UTF-8?B?');
    expect(headers).toContain('Content-Type: text/plain; charset="UTF-8"');
    expect(decodeBase64Url(body.replace(/\r\n/g, ''))).toBe('أهلاً بيك');
  });

  it('leaves an ASCII subject readable and carries the reply headers', () => {
    const mime = buildMimeMessage({
      to: 'a@b.com',
      subject: 'Quote 42',
      body: 'ok',
      inReplyTo: '<abc@mail.gmail.com>',
      references: '<abc@mail.gmail.com>',
    });
    expect(mime).toContain('Subject: Quote 42');
    expect(mime).toContain('In-Reply-To: <abc@mail.gmail.com>');
    expect(mime).toContain('References: <abc@mail.gmail.com>');
  });

  it('collapses a newline in the subject so a header cannot be injected', () => {
    const mime = buildMimeMessage({ to: 'a@b.com', subject: 'hi\r\nBcc: evil@x.com', body: 'x' });
    const [headers = ''] = mime.split('\r\n\r\n');
    const lines = headers.split('\r\n');
    expect(lines.filter((line) => line.startsWith('Bcc:'))).toHaveLength(0);
    expect(lines.filter((line) => line.startsWith('Subject:'))).toHaveLength(1);
  });
});

describe('extractBody', () => {
  it('prefers the text/plain part of a multipart message', () => {
    const body = extractBody({
      mimeType: 'multipart/alternative',
      parts: [
        { mimeType: 'text/plain', body: { data: base64UrlEncode(encodeUtf8('النسخة النصية')) } },
        {
          mimeType: 'text/html',
          body: { data: base64UrlEncode(encodeUtf8('<p>النسخة التانية</p>')) },
        },
      ],
    });
    expect(body).toBe('النسخة النصية');
  });

  it('falls back to stripped text when only HTML is there', () => {
    const body = extractBody({
      mimeType: 'text/html',
      body: { data: base64UrlEncode(encodeUtf8('<p>مرحبا</p><br><p>بك</p>')) },
    });
    expect(body).toBe('مرحبا\nبك');
  });

  it('ignores an attachment part', () => {
    const body = extractBody({
      mimeType: 'multipart/mixed',
      parts: [
        {
          mimeType: 'text/plain',
          filename: 'invoice.pdf',
          body: { data: base64UrlEncode(encodeUtf8('ملف')) },
        },
        { mimeType: 'text/plain', body: { data: base64UrlEncode(encodeUtf8('الرسالة')) } },
      ],
    });
    expect(body).toBe('الرسالة');
  });
});

describe('parseMessage', () => {
  it('reads the headers, the date and the message id', () => {
    const parsed = parseMessage({
      id: 'm1',
      threadId: 't1',
      internalDate: '1797446400000',
      payload: {
        mimeType: 'text/plain',
        headers: [
          { name: 'From', value: 'Osama <osama@rawafed.example>' },
          { name: 'To', value: 'customer@example.com' },
          { name: 'Subject', value: ARABIC },
          { name: 'Date', value: 'Tue, 15 Dec 2026 19:00:00 +0200' },
          { name: 'Message-ID', value: '<abc@mail.gmail.com>' },
        ],
        body: { data: base64UrlEncode(encodeUtf8('النص')) },
      },
    });
    expect(parsed.id).toBe('m1');
    expect(parsed.from).toBe('Osama <osama@rawafed.example>');
    expect(parsed.subject).toBe(ARABIC);
    expect(parsed.body).toBe('النص');
    expect(parsed.messageId).toBe('<abc@mail.gmail.com>');
    expect(parsed.date).toBe(new Date('Tue, 15 Dec 2026 19:00:00 +0200').toISOString());
  });

  it('uses the snippet when there is no readable body', () => {
    const parsed = parseMessage({
      id: 'm2',
      threadId: 't2',
      snippet: 'ملخص',
      payload: { mimeType: 'multipart/mixed', parts: [] },
    });
    expect(parsed.body).toBe('ملخص');
    expect(parsed.messageId).toBeNull();
  });
});

describe('addresses', () => {
  it('builds a search that finds both sides of the conversation', () => {
    expect(buildSearchQuery('a@b.com')).toBe('from:a@b.com OR to:a@b.com');
  });

  it('accepts a real address and refuses a fragment', () => {
    expect(normalizeEmail(' Sales@Example.COM ')).toBe('sales@example.com');
    expect(normalizeEmail('not-an-address')).toBeNull();
    expect(normalizeEmail('a@b')).toBeNull();
    expect(normalizeEmail(null)).toBeNull();
  });

  it('takes the address out of a display name', () => {
    expect(addressOf('Osama <Osama@Example.com>')).toBe('osama@example.com');
    expect(addressOf('osama@example.com')).toBe('osama@example.com');
  });

  it('decodes the entities a mail client sends', () => {
    expect(htmlToText('<div>a &amp; b&nbsp;c</div>')).toBe('a & b c');
  });
});
