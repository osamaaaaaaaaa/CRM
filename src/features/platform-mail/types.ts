/**
 * اعتماد إرسال التقارير على مستوى المنصة: one connection for the whole platform.
 *
 * The value itself never leaves the server: this type carries the state a screen is allowed to
 * know — which provider, which address it sends as, whether it is set, and when it last
 * changed. The credential is written through a function and read by nobody.
 */
export type ReportMailProvider = 'gmail_smtp' | 'gmail_oauth' | 'api_key';

export interface ReportMailConnection {
  provider: ReportMailProvider | null;
  senderEmail: string | null;
  /** True once a credential is stored. */
  connected: boolean;
  updatedAt: string | null;
  /** False while the platform table is not on this project yet. */
  available: boolean;
}

export const EMPTY_REPORT_MAIL: ReportMailConnection = {
  provider: null,
  senderEmail: null,
  connected: false,
  updatedAt: null,
  available: false,
};

/** PostgREST and Postgres both say "no such table" in their own way. */
export function isMissingTableError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = (error as { code?: string }).code;
  return code === '42P01' || code === 'PGRST205' || code === 'PGRST204';
}
