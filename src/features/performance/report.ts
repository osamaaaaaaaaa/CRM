/**
 * The team report: the same figures as the screen, in a file he can send on.
 *
 * CSV is written here with the same rules as the accounting export (UTF-8 with a BOM, comma
 * separated, CRLF, RFC 4180 quoting) so Arabic headers open correctly in Excel. Money is
 * printed in pounds, once, from the piastres the database returns.
 */
import { ar } from '../../i18n/ar';
import { formatCairoDate } from '../../lib/format';
import { countPhrase } from '../../lib/plural';
import { monthLabel } from '../forecast/month';
import { lastActivityOf } from './ranking';
import type { RankedMember, TeamMemberPerformance } from './types';

export type ReportFormat = 'text' | 'money' | 'percent';

export interface ReportMatrix {
  headers: string[];
  formats: ReportFormat[];
  rows: Array<Array<string | number>>;
}

const BOM = '\uFEFF';
const LINE_BREAK = '\r\n';

function poundsFromMinor(minor: number): number {
  return Number((minor / 100).toFixed(2));
}

export function lastActivityText(row: TeamMemberPerformance, now: Date): string {
  const last = lastActivityOf(row.lastActivityAt, now);
  switch (last.kind) {
    case 'none':
      return ar.performance.lastNever;
    case 'today':
      return ar.performance.lastToday;
    case 'yesterday':
      return ar.performance.lastYesterday;
    case 'days':
      return ar.performance.lastDays.replace(
        '{days}',
        countPhrase(last.days, ar.performance.plural.days)
      );
    case 'date':
      return formatCairoDate(last.date);
  }
}

export function roleText(role: string): string {
  const map: Record<string, string> = ar.team.roles;
  return map[role] ?? role;
}

/** One row per member, best first, with the same columns the report screen prints. */
export function reportMatrix(rows: readonly RankedMember[], now: Date): ReportMatrix {
  const columns = ar.performance.report.columns;
  return {
    headers: [
      columns.rank,
      columns.name,
      columns.role,
      columns.leadsOwned,
      columns.leadsTouched,
      columns.followupsDue,
      columns.followupsOverdue,
      columns.dealsOpen,
      columns.dealsWon,
      columns.winRate,
      columns.target,
      columns.won,
      columns.achieved,
      columns.lastActivity,
    ],
    formats: [
      'text',
      'text',
      'text',
      'text',
      'text',
      'text',
      'text',
      'text',
      'text',
      'percent',
      'money',
      'money',
      'percent',
      'text',
    ],
    rows: rows.map((row) => [
      row.rank,
      row.name,
      roleText(row.role),
      row.leadsOwned,
      row.leadsTouched,
      row.followupsDue,
      row.followupsOverdue,
      row.dealsOpen,
      row.dealsWon,
      row.winRatePct ?? '',
      row.targetMinor > 0 ? poundsFromMinor(row.targetMinor) : '',
      poundsFromMinor(row.wonMinor),
      row.achievedPct ?? '',
      lastActivityText(row, now),
    ]),
  };
}

function csvField(text: string): string {
  if (/[",\r\n]/.test(text) || text.trim() !== text) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function printCell(value: string | number, format: ReportFormat): string {
  if (typeof value === 'string') return value;
  if (format === 'money') return value.toFixed(2);
  return String(value);
}

export function matrixToCsv(matrix: ReportMatrix): string {
  const lines: string[] = [matrix.headers.map(csvField).join(',')];
  for (const row of matrix.rows) {
    const cells = matrix.headers.map((_, index) =>
      csvField(printCell(row[index] ?? '', matrix.formats[index] ?? 'text'))
    );
    lines.push(cells.join(','));
  }
  return `${BOM}${lines.join(LINE_BREAK)}${LINE_BREAK}`;
}

export function matrixToCsvBlob(matrix: ReportMatrix): Blob {
  return new Blob([matrixToCsv(matrix)], { type: 'text/csv;charset=utf-8' });
}

/**
 * The same table as a workbook, one sheet, right-to-left, money as a number so Excel can add
 * it up. SheetJS is imported here so the screen and the CSV path never pull it.
 */
export async function matrixToWorkbookBlob(matrix: ReportMatrix): Promise<Blob> {
  const XLSX = await import('xlsx');
  const workbook = XLSX.utils.book_new();
  workbook.Workbook = { Views: [{ RTL: true }] };
  const sheet = XLSX.utils.aoa_to_sheet([matrix.headers, ...matrix.rows.map((row) => [...row])]);

  for (let rowIndex = 0; rowIndex < matrix.rows.length; rowIndex += 1) {
    const row = matrix.rows[rowIndex] ?? [];
    for (let columnIndex = 0; columnIndex < row.length; columnIndex += 1) {
      if (typeof row[columnIndex] !== 'number') continue;
      const address = XLSX.utils.encode_cell({ r: rowIndex + 1, c: columnIndex });
      const cell = sheet[address] as { t: string; z?: string } | undefined;
      if (!cell) continue;
      cell.t = 'n';
      cell.z = matrix.formats[columnIndex] === 'money' ? '#,##0.00' : '#,##0.###';
    }
  }

  sheet['!cols'] = matrix.headers.map((header) => ({ wch: Math.max(12, header.length + 4) }));
  XLSX.utils.book_append_sheet(workbook, sheet, ar.performance.report.title);
  const bytes = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  return new Blob([bytes], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

/** One member's six months, for the file that leaves the member page. */
export function memberHistoryMatrix(
  rows: ReadonlyArray<{
    month: string;
    leadsTouched: number;
    dealsWon: number;
    wonMinor: number;
    targetMinor: number;
    achievedPct: number | null;
  }>
): ReportMatrix {
  const columns = ar.performance.member;
  return {
    headers: [
      columns.historyMonth,
      columns.historyLeads,
      columns.historyWon,
      columns.historyValue,
      columns.historyTarget,
      columns.historyAchieved,
    ],
    formats: ['text', 'text', 'text', 'money', 'money', 'percent'],
    rows: rows.map((row) => [
      monthLabel(row.month),
      row.leadsTouched,
      row.dealsWon,
      poundsFromMinor(row.wonMinor),
      row.targetMinor > 0 ? poundsFromMinor(row.targetMinor) : '',
      row.achievedPct ?? '',
    ]),
  };
}

/** `أداء-الفريق-2026-12.csv`, or a range when the period is longer than a month. */
export function reportFileName(fromKey: string, toKey: string, extension: string): string {
  const suffix = fromKey === toKey ? fromKey : `${fromKey}_${toKey}`;
  return `${ar.performance.report.fileBase}-${suffix}.${extension}`;
}
