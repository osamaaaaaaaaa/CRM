/**
 * Shapes shared by the AI client, the screens and the `ai-assist` edge
 * function. `AiRecordSnapshot` mirrors `RecordSnapshot` in
 * `supabase/functions/ai-assist/prompts.ts`; change both together.
 */

export type AiAssistAction = 'summarize' | 'followup' | 'extract';

export type AiErrorCode =
  | 'not_configured'
  | 'not_deployed'
  | 'unauthorized'
  | 'bad_request'
  | 'bad_response'
  | 'provider_error'
  | 'timeout'
  | 'network';

export interface AiStatus {
  configured: boolean;
  provider: string;
  model: string | null;
}

export interface AiActivitySnapshot {
  kind: string;
  subject: string;
  when: string;
  done: boolean;
}

export interface AiRecordSnapshot {
  kind: 'lead' | 'deal';
  name: string;
  company: string | null;
  jobTitle: string | null;
  phone: string | null;
  email: string | null;
  source: string | null;
  stage: string | null;
  priority: string | null;
  amount: string | null;
  createdAt: string | null;
  nextFollowUp: string | null;
  daysOpen: number | null;
  notes: string | null;
  activities: AiActivitySnapshot[];
}

export interface AiSummary {
  summary: string;
  nextStep: string;
  why: string;
}

export interface AiFollowUp {
  message: string;
}

export interface AiExtraction {
  name: string | null;
  company: string | null;
  jobTitle: string | null;
  phone: string | null;
  email: string | null;
  source: string | null;
  city: string | null;
  interest: string | null;
  budgetEgp: string | null;
}
