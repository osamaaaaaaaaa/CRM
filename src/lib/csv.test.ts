import { describe, expect, it } from 'vitest';
import { detectDelimiter, parseCsv } from './csv';

describe('parseCsv', () => {
  it('reads a plain comma file', () => {
    expect(parseCsv('name,phone\nAhmed,+201001234567\n')).toEqual([
      ['name', 'phone'],
      ['Ahmed', '+201001234567'],
    ]);
  });

  it('keeps commas, quotes and newlines inside quoted fields', () => {
    const csv = 'name,notes\n"Salem, Co","قال ""تمام""\nسطر تاني"\n';
    expect(parseCsv(csv)).toEqual([
      ['name', 'notes'],
      ['Salem, Co', 'قال "تمام"\nسطر تاني'],
    ]);
  });

  it('handles CRLF line endings and a UTF-8 BOM', () => {
    const csv = '\ufeffname,email\r\nMona,mona@example.com\r\n';
    expect(parseCsv(csv)).toEqual([
      ['name', 'email'],
      ['Mona', 'mona@example.com'],
    ]);
  });

  it('sniffs a semicolon delimiter and keeps ragged rows', () => {
    const csv = 'name;phone;company\nAli;01001234567\n';
    expect(detectDelimiter(csv)).toBe(';');
    expect(parseCsv(csv)).toEqual([
      ['name', 'phone', 'company'],
      ['Ali', '01001234567'],
    ]);
  });

  it('drops the trailing empty line instead of adding a blank row', () => {
    expect(parseCsv('a,b\n1,2\n\n')).toHaveLength(2);
  });

  it('returns no rows for an empty string', () => {
    expect(parseCsv('')).toEqual([]);
  });
});
