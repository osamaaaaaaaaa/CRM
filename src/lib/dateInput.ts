import { cairoWallClock, fromCairoWallClock } from '../features/reminders/schedule';

/**
 * The two date fields the app shows a person, in the order an Arabic interface reads them:
 * `14/12/2026` for a day and `14/12/2026 20:41` for a moment. The browser's own date picker
 * prints `mm/dd/yyyy` wherever the browser is set to the United States, which is the one
 * thing an Arabic screen must not show, so the fields are plain text with these two formats.
 */
const DAY_PATTERN = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
const MOMENT_PATTERN = /^(\d{1,2})\/(\d{1,2})\/(\d{4})[\s,]+(\d{1,2}):(\d{2})$/;

/**
 * The product prints its dates in Arabic-Indic digits (١٧ ديسمبر ٢٠٢٦), so a person may well
 * type ٣١/١٢/٢٠٢٦ back into a field. Both digit sets are read as the same number; the field
 * shows what was typed, and only the machine value it hands over is normalised.
 */
function latinDigits(text: string): string {
  return text
    .replace(/[\u0660-\u0669]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0));
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function realDay(day: number, month: number, year: number): boolean {
  if (month < 1 || month > 12 || day < 1) return false;
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

/** `2026-12-14` → `14/12/2026`. */
export function toDayInput(day: string | null | undefined): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec((day ?? '').trim());
  if (!match) return '';
  return `${match[3]}/${match[2]}/${match[1]}`;
}

/** `14/12/2026` → `2026-12-14`, or null when it is not a day that exists. */
export function parseDayInput(text: string): string | null {
  const match = DAY_PATTERN.exec(latinDigits(text).trim());
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (!realDay(day, month, year)) return null;
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

/** The instant as the Cairo wall clock a person keeps: `14/12/2026 20:41`. */
export function toDateTimeInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const wall = cairoWallClock(date);
  return `${pad2(wall.day)}/${pad2(wall.month)}/${wall.year} ${pad2(wall.hour)}:${pad2(wall.minute)}`;
}

/**
 * `14/12/2026 20:41` read as Cairo wall clock, the way the reminders screen reads its own
 * input, so the same typed moment lands on the same instant whatever timezone the browser
 * is set to. Null when the text is not a moment that exists.
 */
export function parseDateTimeInput(text: string): string | null {
  const match = MOMENT_PATTERN.exec(latinDigits(text).trim());
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  if (!realDay(day, month, year) || hour > 23 || minute > 59) return null;
  return fromCairoWallClock({ year, month, day, hour, minute }).toISOString();
}
