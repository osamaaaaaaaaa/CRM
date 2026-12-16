import { describe, expect, it } from 'vitest';
import { printCell, tableToCsv, tablesToWorkbookBytes } from './files';
import type { ExportTable } from './build';

const TABLE: ExportTable = {
  section: 'invoices',
  sheetName: 'فواتير',
  fileNameBase: 'فواتير-2026-12-01-2026-12-16',
  headers: ['رقم الفاتورة', 'وصف البند', 'الكمية', 'الإجمالي'],
  formats: ['text', 'text', 'quantity', 'money'],
  rows: [
    ['INV-2026-0001', 'توريد وتركيب، ٣ وحدات', 3, 113_316.57],
    ['INV-2026-0001', 'بند فيه "علامات" تنصيص, وفاصلة', 1.5, 2_400.5],
    ['', 'الإجمالي (كل فاتورة مرة واحدة)', '', 115_717.07],
  ],
};

describe('printCell', () => {
  it('prints money with two decimals and leaves text alone', () => {
    expect(printCell(113_316.57, 'money')).toBe('113316.57');
    expect(printCell(2_400.5, 'money')).toBe('2400.50');
    expect(printCell(3, 'quantity')).toBe('3');
    expect(printCell('INV-2026-0001', 'text')).toBe('INV-2026-0001');
  });
});

describe('tableToCsv', () => {
  const csv = tableToCsv(TABLE);
  const lines = csv.replace(/^\uFEFF/, '').split('\r\n');

  it('starts with a UTF-8 BOM so Excel shows the Arabic headers', () => {
    expect(csv.charCodeAt(0)).toBe(0xfeff);
  });

  it('writes the Arabic headers as the first row', () => {
    expect(lines[0]).toBe('رقم الفاتورة,وصف البند,الكمية,الإجمالي');
  });

  it('quotes a field that holds a comma or a quote, and leaves an Arabic comma alone', () => {
    expect(lines[1]).toBe('INV-2026-0001,توريد وتركيب، ٣ وحدات,3,113316.57');
    expect(lines[2]).toBe('INV-2026-0001,"بند فيه ""علامات"" تنصيص, وفاصلة",1.5,2400.50');
  });

  it('keeps the total row and ends with a line break', () => {
    expect(lines[3]).toBe(',الإجمالي (كل فاتورة مرة واحدة),,115717.07');
    expect(csv.endsWith('\r\n')).toBe(true);
    expect(lines[lines.length - 1]).toBe('');
  });
});

describe('tablesToWorkbookBytes', () => {
  it('writes one right-to-left sheet per table with numeric money cells', async () => {
    const XLSX = await import('xlsx');
    const bytes = await tablesToWorkbookBytes([TABLE]);
    const workbook = XLSX.read(bytes, { type: 'array', cellNF: true });

    expect(workbook.SheetNames).toEqual(['فواتير']);
    expect(workbook.Workbook?.Views?.[0]?.RTL).toBe(true);

    const sheet = workbook.Sheets['فواتير'];
    expect(sheet).toBeDefined();
    if (!sheet) return;

    expect(sheet['A1']?.v).toBe('رقم الفاتورة');
    expect(sheet['D2']?.v).toBe(113_316.57);
    expect(sheet['D2']?.t).toBe('n');
    expect(sheet['D2']?.z).toBe('#,##0.00');
    expect(sheet['C2']?.v).toBe(3);
    expect(sheet['C3']?.v).toBe(1.5);
    expect(sheet['B4']?.v).toBe('الإجمالي (كل فاتورة مرة واحدة)');
  });
});
