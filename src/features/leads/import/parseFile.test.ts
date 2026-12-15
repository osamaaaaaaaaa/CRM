import { describe, expect, it } from 'vitest';
import { ImportFileError, parseImportFile } from './parseFile';

function csvFile(content: string, name = 'leads.csv'): File {
  return new File([content], name, { type: 'text/csv' });
}

describe('parseImportFile', () => {
  it('parses a CSV file into rows', async () => {
    const sheet = await parseImportFile(csvFile('name,phone\nAhmed,01001234567\n'));
    expect(sheet.sheetName).toBeNull();
    expect(sheet.rows).toEqual([
      ['name', 'phone'],
      ['Ahmed', '01001234567'],
    ]);
  });

  it('drops trailing empty rows', async () => {
    const sheet = await parseImportFile(csvFile('name,phone\nAhmed,01001234567\n,\n'));
    expect(sheet.rows).toHaveLength(2);
  });

  it('rejects an unsupported extension', async () => {
    await expect(parseImportFile(csvFile('x', 'leads.pdf'))).rejects.toMatchObject({
      code: 'unsupported_type',
    });
  });

  it('rejects an empty file', async () => {
    await expect(parseImportFile(csvFile(''))).rejects.toBeInstanceOf(ImportFileError);
  });
});
