/**
 * Turning an export table into the bytes a bookkeeper downloads.
 *
 * CSV is written here (no dependency): UTF-8 with a BOM so Excel on an Arabic Windows shows
 * the headers, comma separated, CRLF line endings, and RFC 4180 quoting. XLSX goes through
 * SheetJS, imported dynamically so the CSV path and the main bundle never pull it.
 */
import type { CellFormat, CellValue, ExportTable } from './build';

const BOM = '\uFEFF';
const LINE_BREAK = '\r\n';
export const XLSX_MIME_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export const CSV_MIME_TYPE = 'text/csv;charset=utf-8';

/** How one cell prints in a text file: money with two decimals, nothing else re-formatted. */
export function printCell(value: CellValue, format: CellFormat): string {
  if (typeof value === 'string') return value;
  if (format === 'money') return value.toFixed(2);
  return String(value);
}

function csvField(text: string): string {
  if (/[",\r\n]/.test(text) || text.trim() !== text) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function tableToCsv(table: ExportTable): string {
  const lines: string[] = [table.headers.map(csvField).join(',')];
  for (const row of table.rows) {
    const cells = table.headers.map((_, index) =>
      csvField(printCell(row[index] ?? '', table.formats[index] ?? 'text'))
    );
    lines.push(cells.join(','));
  }
  return `${BOM}${lines.join(LINE_BREAK)}${LINE_BREAK}`;
}

export function tableToCsvBlob(table: ExportTable): Blob {
  return new Blob([tableToCsv(table)], { type: CSV_MIME_TYPE });
}

/**
 * One workbook, one sheet per table, with the sheet view set to right-to-left so the
 * Arabic headers and the numbers read the way the screen reads.
 */
export async function tablesToWorkbookBytes(tables: ExportTable[]): Promise<ArrayBuffer> {
  const XLSX = await import('xlsx');
  const workbook = XLSX.utils.book_new();
  // Right-to-left is a workbook view flag in the file format; SheetJS writes the per-sheet
  // `!views` entry nowhere, so the window itself is what carries the direction.
  workbook.Workbook = { Views: [{ RTL: true }] };

  for (const table of tables) {
    const matrix: CellValue[][] = [table.headers, ...table.rows.map((row) => [...row])];
    const sheet = XLSX.utils.aoa_to_sheet(matrix);

    for (let rowIndex = 0; rowIndex < table.rows.length; rowIndex += 1) {
      const row = table.rows[rowIndex] ?? [];
      for (let columnIndex = 0; columnIndex < row.length; columnIndex += 1) {
        if (typeof row[columnIndex] !== 'number') continue;
        const address = XLSX.utils.encode_cell({ r: rowIndex + 1, c: columnIndex });
        // SheetJS types the worksheet index signature as `any`; the address comes from
        // encode_cell inside the sheet we just built, so it is a real cell.
        const cell = sheet[address] as { t: string; z?: string } | undefined;
        if (!cell) continue;
        cell.t = 'n';
        cell.z = table.formats[columnIndex] === 'money' ? '#,##0.00' : '#,##0.###';
      }
    }

    sheet['!cols'] = table.headers.map((header, index) => ({
      wch: index === 4 ? 44 : Math.max(12, header.length + 4),
    }));
    XLSX.utils.book_append_sheet(workbook, sheet, table.sheetName);
  }

  const bytes = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  return bytes;
}

export async function tablesToWorkbook(tables: ExportTable[]): Promise<Blob> {
  const bytes = await tablesToWorkbookBytes(tables);
  return new Blob([bytes], { type: XLSX_MIME_TYPE });
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Revoked on the next tick so Safari has started the download before the URL dies.
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}
