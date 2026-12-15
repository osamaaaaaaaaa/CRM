/**
 * RFC 4180 style CSV reader: quoted fields, escaped quotes, CRLF/CR/LF, BOM,
 * and delimiter sniffing so files exported from Egyptian Excel (semicolon) and
 * Google Sheets (comma) both land on the same rows.
 */

export interface ParsedCsv {
  rows: string[][];
  delimiter: string;
}

const CANDIDATE_DELIMITERS = [',', ';', '\t', '|'];

export function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

function countOutsideQuotes(text: string, delimiter: string): number {
  let count = 0;
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (char === '"') {
      if (inQuotes && text[i + 1] === '"') {
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (char === delimiter && !inQuotes) {
      count += 1;
    }
  }

  return count;
}

/** Picks the delimiter that appears most often outside quotes in the first lines. */
export function detectDelimiter(text: string): string {
  const sample = stripBom(text)
    .split(/\r\n|\n|\r/)
    .slice(0, 20)
    .join('\n');
  let best = ',';
  let bestScore = 0;

  for (const delimiter of CANDIDATE_DELIMITERS) {
    const score = countOutsideQuotes(sample, delimiter);
    if (score > bestScore) {
      best = delimiter;
      bestScore = score;
    }
  }

  return best;
}

export function parseCsv(input: string, delimiter?: string): string[][] {
  const text = stripBom(input);
  const separator = delimiter ?? detectDelimiter(text);
  const rows: string[][] = [];

  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let rowHasContent = false;

  function flushRow() {
    row.push(field);
    field = '';
    if (rowHasContent || row.some((cell) => cell !== '')) {
      rows.push(row);
    }
    row = [];
    rowHasContent = false;
  }

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];

    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
      rowHasContent = true;
      continue;
    }

    if (char === separator) {
      row.push(field);
      field = '';
      rowHasContent = true;
      continue;
    }

    if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') {
        i += 1;
      }
      flushRow();
      continue;
    }

    field += char;
    rowHasContent = true;
  }

  // An unterminated quote is a broken file; keep what was read instead of
  // silently dropping the tail.
  if (row.length > 0 || field !== '' || rowHasContent) {
    flushRow();
  }

  return rows;
}

export function parseCsvWithDelimiter(input: string): ParsedCsv {
  const delimiter = detectDelimiter(input);
  return { rows: parseCsv(input, delimiter), delimiter };
}
