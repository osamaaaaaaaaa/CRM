import { describe, expect, it } from 'vitest';
import { fieldLabel, formatFieldValue, recordReference, recordTitle, tableLabel } from './labels';

describe('reading a log row as a product', () => {
  it('names the audited table in Arabic', () => {
    expect(tableLabel('call_recordings')).toBe('المكالمات');
    expect(tableLabel('leads')).toBe('الليدز');
    expect(tableLabel('some_new_table')).toBe('سجل');
  });

  it('names the fields it knows and keeps an unknown one out of English', () => {
    expect(fieldLabel('intent_score')).toBe('نية الشراء');
    expect(fieldLabel('mystery_column')).toBe('حقل');
  });

  it('reads a call analysis as a sentence instead of raw JSON', () => {
    const text = formatFieldValue('call_recordings', 'analysis', {
      tone: 'متردد',
      intent_score: 60,
      summary: 'العميل استفسر عن شقة ١٤٠ متر',
    });
    expect(text).toContain('نبرة العميل متردد');
    expect(text).toContain('نية الشراء 60 من 100');
    expect(text).not.toContain('{');
  });

  it('keeps a long transcript from taking over the row', () => {
    const text = formatFieldValue('call_recordings', 'transcript', 'ا'.repeat(400));
    expect(text.length).toBeLessThan(140);
    expect(text.endsWith('…')).toBe(true);
  });

  it('names a call by what it was, not by a cut-off id', () => {
    const reference = recordReference({
      table_name: 'call_recordings',
      after_values: { status: 'analysed' },
      before_values: null,
    });
    expect(reference).toBe('المكالمات');
    expect(reference).not.toContain('b48ecf58');
  });

  it('still names a record the log kept a title for', () => {
    expect(recordTitle({ name: 'مراجعة الجودة' }, 'id-1')).toBe('مراجعة الجودة');
  });
});
