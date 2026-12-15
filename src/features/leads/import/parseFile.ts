import { parseCsv } from '../../../lib/csv';
import { normalizeText } from '../../../lib/normalize';

export type ImportFileErrorCode =
  'unsupported_type' | 'empty_file' | 'too_large' | 'too_many_rows' | 'unreadable';

export class ImportFileError extends Error {
  readonly code: ImportFileErrorCode;

  constructor(code: ImportFileErrorCode) {
    super(code);
    this.name = 'ImportFileError';
    this.code = code;
  }
}

export const MAX_IMPORT_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_IMPORT_ROWS = 5000;

export interface ParsedSheet {
  rows: string[][];
  sheetName: string | null;
}

function extensionOf(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot < 0 ? '' : fileName.slice(dot + 1).toLowerCase();
}

function trimTrailingEmptyRows(rows: string[][]): string[][] {
  let end = rows.length;
  while (end > 0) {
    const row = rows[end - 1];
    if (row && row.some((cell) => normalizeText(cell) !== '')) break;
    end -= 1;
  }
  return rows.slice(0, end);
}

/**
 * Reads a .csv or .xlsx file into raw cell strings. CSV is parsed in-house (no
 * dependency); XLSX goes through SheetJS, which is loaded only when an .xlsx
 * file is actually chosen so the CSV path stays lean.
 */
export async function parseImportFile(file: File): Promise<ParsedSheet> {
  if (file.size === 0) throw new ImportFileError('empty_file');
  if (file.size > MAX_IMPORT_FILE_BYTES) throw new ImportFileError('too_large');

  const extension = extensionOf(file.name);

  if (extension === 'csv' || extension === 'txt') {
    const rows = trimTrailingEmptyRows(parseCsv(await file.text()));
    if (rows.length === 0) throw new ImportFileError('empty_file');
    if (rows.length > MAX_IMPORT_ROWS) throw new ImportFileError('too_many_rows');
    return { rows, sheetName: null };
  }

  if (extension === 'xlsx' || extension === 'xls') {
    let rows: string[][];

    try {
      const XLSX = await import('xlsx');
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array', cellFormula: false, cellHTML: false });
      const sheetName = workbook.SheetNames[0];
      if (!sheetName) throw new ImportFileError('empty_file');
      const sheet = workbook.Sheets[sheetName];
      if (!sheet) throw new ImportFileError('empty_file');

      const cells = XLSX.utils.sheet_to_json<string[]>(sheet, {
        header: 1,
        raw: false,
        defval: '',
        blankrows: false,
      });

      rows = cells.map((row) => (Array.isArray(row) ? row.map((cell) => normalizeText(cell)) : []));
      rows = trimTrailingEmptyRows(rows);
      if (rows.length === 0) throw new ImportFileError('empty_file');
      if (rows.length > MAX_IMPORT_ROWS) throw new ImportFileError('too_many_rows');

      return { rows, sheetName };
    } catch (error) {
      if (error instanceof ImportFileError) throw error;
      throw new ImportFileError('unreadable');
    }
  }

  throw new ImportFileError('unsupported_type');
}
