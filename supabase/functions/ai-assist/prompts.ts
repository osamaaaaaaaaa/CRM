/**
 * Prompt text and response schemas for the three assists.
 *
 * The record snapshot the browser sends is mirrored by
 * `src/features/ai/types.ts`; keep the two in step.
 *
 * The enum key lists below are the database values from the `leads` table (the
 * Arabic labels for them live in `src/i18n/ar.ts`), not copy. The model returns
 * keys, so the client never has to guess at free-form Arabic.
 */

export type AiAction = 'summarize' | 'followup' | 'extract';

export interface ActivitySnapshot {
  kind: string;
  subject: string;
  when: string;
  done: boolean;
}

export interface RecordSnapshot {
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
  activities: ActivitySnapshot[];
}

export interface PromptSet {
  system: string;
  user: string;
  schema: Record<string, unknown>;
}

export const SOURCE_KEYS = [
  'facebook',
  'whatsapp',
  'website',
  'referral',
  'cold_call',
  'exhibition',
  'other',
] as const;

export const CITY_KEYS = [
  'cairo',
  'giza',
  'alexandria',
  'mansoura',
  'tanta',
  'tenth_ramadan',
  'sixth_october',
  'new_cairo',
  'assuit',
  'aswan',
  'other',
] as const;

export const MAX_CONVERSATION_CHARS = 8000;

const SYSTEM = [
  'انت مساعد مبيعات جوه CRM مصري اسمه رَوافد.',
  'بتتكلم عربي مصري بسيط ومهني، مش فصحى تقيلة، ومش عامية زيادة.',
  'قواعدك الثابتة:',
  '1. ما تخترعش أي معلومة مش مكتوبة في البيانات اللي جاية. لو حقل مش موجود، متتكلمش عنه ومتخمّنش.',
  '2. ما تدّيش وعود ولا أسعار ولا مواعيد ولا شروط من عندك.',
  '3. ما تتكلمش عن نفسك ولا تقول إنك ذكاء اصطناعي ولا تذكر النظام.',
  '4. ترجع JSON بس، من غير أي كلام حواليه ومن غير علامات كود.',
].join('\n');

const SUMMARY_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    summary: {
      type: 'string',
      description: 'جملتين أو تلاتة بالعربي المصري عن العميل ووضعه الحالي',
    },
    next_step: { type: 'string', description: 'خطوة واحدة عملية واضحة جاية' },
    why: { type: 'string', description: 'سبب الخطوة ده، من البيانات نفسها' },
  },
  required: ['summary', 'next_step', 'why'],
};

const FOLLOWUP_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    message: { type: 'string', description: 'رسالة واتساب قصيرة جاهزة للنسخ' },
  },
  required: ['message'],
};

const EXTRACT_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    name: { type: 'string', description: 'اسم العميل، أو نص فاضي' },
    company: { type: 'string', description: 'اسم الشركة أو جهة العمل، أو نص فاضي' },
    job_title: { type: 'string', description: 'المسمى الوظيفي، أو نص فاضي' },
    phone: { type: 'string', description: 'الموبايل بصيغة دولية زي +201012345678، أو نص فاضي' },
    email: { type: 'string', description: 'الإيميل، أو نص فاضي' },
    source: { type: 'string', description: `واحد من: ${SOURCE_KEYS.join(', ')}، أو نص فاضي` },
    city: { type: 'string', description: `واحد من: ${CITY_KEYS.join(', ')}، أو نص فاضي` },
    interest: { type: 'string', description: 'اهتمام العميل أو احتياجه في جملة قصيرة، أو نص فاضي' },
    budget_egp: {
      type: 'string',
      description: 'الميزانية بالجنيه كأرقام لو اتذكرت صريح، أو نص فاضي',
    },
  },
  required: [
    'name',
    'company',
    'job_title',
    'phone',
    'email',
    'source',
    'city',
    'interest',
    'budget_egp',
  ],
};

export function buildPrompt(
  action: AiAction,
  record: RecordSnapshot | null,
  conversation: string
): PromptSet {
  if (action === 'summarize') {
    return {
      system: SYSTEM,
      user: [
        'دي بيانات سجل من الـ CRM (JSON).',
        'لخّصها في summary: العميل ده مين، وواقف فين دلوقتي، وآخر اللي حصل معاه.',
        'وبعدين اقترح next_step: خطوة واحدة بس عملية، و why: سببها من البيانات.',
        'لو البيانات ناقصة، قول اللي موجود بس ومتكمّلش من عندك.',
        '',
        JSON.stringify(record, null, 2),
      ].join('\n'),
      schema: SUMMARY_SCHEMA,
    };
  }

  if (action === 'followup') {
    return {
      system: SYSTEM,
      user: [
        'اكتب رسالة واتساب قصيرة (٣ جمل كتير) للعميل ده، بالعربي المصري، بأدب ومهنية، وجاهزة للنسخ.',
        'استخدم اللي في البيانات بس: اسمه، مصدره، مرحلته، وآخر متابعة.',
        'متخترعش تفاصيل ولا أسعار ولا مواعيد. اقفل بسؤال أو خطوة واضحة.',
        'متكتبش أي حاجة عن إنك مساعد أو عن النظام.',
        '',
        JSON.stringify(record, null, 2),
      ].join('\n'),
      schema: FOLLOWUP_SCHEMA,
    };
  }

  return {
    system: SYSTEM,
    user: [
      'دي محادثة واتساب بين مندوب مبيعات وعميل محتمل. استخرج منها بيانات الليد.',
      `source لازم يكون واحد من: ${SOURCE_KEYS.join(', ')} — اختار الأقرب، ولو مش واضح سيبه فاضي.`,
      `city لازم يكون واحد من: ${CITY_KEYS.join(', ')} — ولو مش مذكور سيبه فاضي.`,
      'phone يتحول لصيغة دولية تبدأ بـ +20 لو الرقم مصري.',
      'budget_egp أرقام بس لو اتذكرت صريحة.',
      'أي حقل مش موجود في المحادثة سيبه نص فاضي. متخمّنش ولا تكمّل من عندك.',
      '',
      'المحادثة:',
      conversation,
    ].join('\n'),
    schema: EXTRACT_SCHEMA,
  };
}

/** Coerces whatever the browser sent into the snapshot shape, with hard limits. */
export function sanitizeRecord(input: unknown): RecordSnapshot | null {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return null;
  const raw = input as Record<string, unknown>;
  const kind = raw.kind === 'deal' ? 'deal' : raw.kind === 'lead' ? 'lead' : null;
  const name = text(raw.name, 160);
  if (!kind || !name) return null;

  const activities: ActivitySnapshot[] = [];
  if (Array.isArray(raw.activities)) {
    for (const item of raw.activities.slice(0, 8)) {
      if (typeof item !== 'object' || item === null) continue;
      const activity = item as Record<string, unknown>;
      const subject = text(activity.subject, 200);
      if (!subject) continue;
      activities.push({
        kind: text(activity.kind, 40) ?? '',
        subject,
        when: text(activity.when, 60) ?? '',
        done: activity.done === true,
      });
    }
  }

  const daysOpen =
    typeof raw.daysOpen === 'number' && Number.isFinite(raw.daysOpen)
      ? Math.max(0, Math.round(raw.daysOpen))
      : null;

  return {
    kind,
    name,
    company: text(raw.company, 160),
    jobTitle: text(raw.jobTitle, 120),
    phone: text(raw.phone, 40),
    email: text(raw.email, 160),
    source: text(raw.source, 80),
    stage: text(raw.stage, 120),
    priority: text(raw.priority, 40),
    amount: text(raw.amount, 40),
    createdAt: text(raw.createdAt, 60),
    nextFollowUp: text(raw.nextFollowUp, 60),
    daysOpen,
    notes: text(raw.notes, 600),
    activities,
  };
}

function text(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed === '') return null;
  return trimmed.slice(0, max);
}
