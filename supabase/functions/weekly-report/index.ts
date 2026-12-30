/**
 * تقرير الأسبوع — the weekly report, rendered once and sent by mail.
 *
 * Two ways in:
 *   • the quarter-hour tick, authenticated by the token in `private.report_tick`.
 *   • a platform admin, for one test mail to one address (`{ tenantId, to }`).
 *
 * The body is not written here. It is `weeklyReport(buildWeeklyFacts(...))` — the same functions
 * the screen calls, imported from the app's own source — so the mail and the page cannot drift
 * into two versions of the same week.
 */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { SMTPClient } from 'https://deno.land/x/denomailer@1.6.0/mod.ts';
import { ar } from '../../../src/i18n/ar.ts';
import { buildPerformancePayload } from '../../../src/features/performance/fallback.ts';
import { achievedPct, idleDaysOf, winRatePct } from '../../../src/features/performance/ranking.ts';
import { scoreTeam } from '../../../src/features/performance/score.ts';
import {
  buildWeeklyFacts,
  weekBounds,
  weeklyReport,
  weeklyReportText,
} from '../../../src/features/performance/weekly.ts';
import { IDLE_AFTER_DAYS } from '../../../src/features/performance/types.ts';
import type { TeamMemberPerformance } from '../../../src/features/performance/types.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const CREDENTIAL_KEY = Deno.env.get('REPORT_CREDENTIAL_KEY') ?? '';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const service = () => createClient(SUPABASE_URL, SERVICE_ROLE, { auth: { persistSession: false } });

function encodeUtf8(value: string): Uint8Array {
  return new TextEncoder().encode(value);
}

function decodeBase64(value: string): Uint8Array {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(padded + '='.repeat((4 - (padded.length % 4)) % 4));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

async function cipherKey(secret: string): Promise<CryptoKey> {
  const digest = await crypto.subtle.digest('SHA-256', encodeUtf8(secret));
  return crypto.subtle.importKey('raw', digest, { name: 'AES-GCM' }, false, ['decrypt']);
}

async function decryptCredential(context: string, value: string): Promise<string> {
  const [version, iv, data, extra] = value.split('.');
  if (version !== 'gcm1' || !iv || !data || extra !== undefined) {
    throw new Error('unsupported credential');
  }
  const opened = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: decodeBase64(iv), additionalData: encodeUtf8(context) },
    await cipherKey(CREDENTIAL_KEY),
    decodeBase64(data)
  );
  return new TextDecoder().decode(opened);
}

function cairoParts(now: Date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Cairo',
    weekday: 'short',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const read = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return {
    weekday: weekdays.indexOf(read('weekday')),
    dayKey: `${read('year')}-${read('month')}-${read('day')}`,
    minutes: (Number(read('hour')) % 24) * 60 + Number(read('minute')),
  };
}

function shiftDay(dayKey: string, days: number): string {
  const [year, month, day] = dayKey.split('-').map(Number);
  const next = new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, (day ?? 1) + days));
  return next.toISOString().slice(0, 10);
}

interface SettingsRow {
  tenant_id: string;
  enabled: boolean;
  recipients: string[];
  weekday: number;
  send_hour: number;
  send_minute: number;
  last_sent_at: string | null;
}

async function loadPayload(
  client: ReturnType<typeof service>,
  tenantId: string,
  fromKey: string,
  toKey: string,
  todayKey: string
) {
  const [membersRes, stagesRes, leadsRes, activitiesRes, dealsRes, targetsRes] = await Promise.all([
    client
      .from('memberships')
      .select('user_id,role,display_name')
      .eq('tenant_id', tenantId)
      .eq('status', 'active'),
    client.from('pipeline_stages').select('id,is_won,is_lost').eq('tenant_id', tenantId),
    client
      .from('leads')
      .select('id,owner_id,created_at,updated_at')
      .eq('tenant_id', tenantId)
      .not('owner_id', 'is', null),
    client
      .from('activities')
      .select('assigned_to,lead_id,due_at,completed_at,created_at')
      .eq('tenant_id', tenantId)
      .not('assigned_to', 'is', null),
    client
      .from('deals')
      .select('id,title,owner_id,lead_id,stage_id,amount_minor,created_at,updated_at')
      .eq('tenant_id', tenantId)
      .not('owner_id', 'is', null),
    client
      .from('sales_targets')
      .select('user_id,period_start,target_minor')
      .eq('tenant_id', tenantId),
  ]);

  for (const result of [membersRes, stagesRes, leadsRes, activitiesRes, dealsRes, targetsRes]) {
    if (result.error) throw result.error;
  }

  const members = (membersRes.data ?? []) as Array<{
    user_id: string;
    role: string;
    display_name: string | null;
  }>;

  return {
    members,
    payload: buildPerformancePayload({
      memberIds: members.map((member) => member.user_id),
      leads: (leadsRes.data ?? []) as never,
      activities: (activitiesRes.data ?? []) as never,
      deals: (dealsRes.data ?? []) as never,
      stages: (stagesRes.data ?? []) as never,
      targets: (targetsRes.data ?? []) as never,
      fromKey,
      toKey,
      todayKey,
    }),
  };
}

function renderWeek(
  payload: ReturnType<typeof buildPerformancePayload>,
  members: Array<{ user_id: string; role: string; display_name: string | null }>,
  now: Date,
  periodLabel: string
): string {
  const named = new Map(members.map((member) => [member.user_id, member]));
  const rows: TeamMemberPerformance[] = payload.members.map((metrics) => {
    const member = named.get(metrics.userId);
    const name = (member?.display_name ?? '').trim() || ar.performance.unnamed;
    const idleDays = idleDaysOf(metrics.lastActivityAt, now);
    return {
      ...metrics,
      name,
      role: member?.role ?? '',
      achievedPct: achievedPct(metrics.wonMinor, metrics.targetMinor),
      winRatePct: winRatePct(metrics.dealsWon, metrics.dealsLost),
      idleDays,
      isIdle: idleDays === null || idleDays >= IDLE_AFTER_DAYS,
    };
  });

  const facts = buildWeeklyFacts({
    rows,
    scores: scoreTeam(rows),
    stalled: payload.stalled,
    fromKey: payload.from,
    toKey: payload.to,
    periodLabel,
  });

  return weeklyReportText(weeklyReport(facts));
}

async function sendMail(options: {
  senderEmail: string;
  to: string[];
  subject: string;
  body: string;
}): Promise<void> {
  const { data, error } = await service()
    .from('platform_report_mail')
    .select('ciphertext,provider,sender_email')
    .maybeSingle();
  if (error) throw error;
  if (!data?.ciphertext) throw new Error('no_credential');
  if (CREDENTIAL_KEY.length < 32) throw new Error('missing_credential_key');

  const password = await decryptCredential(
    `platform-report-mail:${data.provider}:${data.sender_email}`,
    data.ciphertext as string
  );

  const client = new SMTPClient({
    connection: {
      hostname: 'smtp.gmail.com',
      port: 465,
      tls: true,
      auth: { username: options.senderEmail, password },
    },
  });
  try {
    await client.send({
      from: options.senderEmail,
      to: options.to,
      subject: options.subject,
      content: options.body,
    });
  } finally {
    await client.close().catch(() => {});
  }
}

async function tick(request: Request): Promise<Response> {
  const provided = request.headers.get('x-report-tick') ?? '';
  const { data: tickOk, error: tickError } = await service().rpc('verify_report_tick', {
    provided,
  });
  // A missing/broken verify function is an operator problem, not a bad token:
  // say so distinctly instead of masking it as bad_tick forever.
  if (tickError) return json({ error: 'tick_check_failed', detail: tickError.message }, 500);
  if (tickOk !== true) return json({ error: 'bad_tick' }, 403);

  const now = new Date();
  const { weekday, dayKey, minutes } = cairoParts(now);
  const { data: rows, error } = await service()
    .from('report_settings')
    .select('tenant_id,enabled,recipients,weekday,send_hour,send_minute,last_sent_at')
    .eq('enabled', true)
    .eq('weekday', weekday);
  if (error) return json({ error: error.message }, 500);

  const due = ((rows ?? []) as SettingsRow[]).filter((row) => {
    const slot = row.send_hour * 60 + row.send_minute;
    if (minutes < slot || minutes >= slot + 15) return false;
    if (!row.last_sent_at) return true;
    return row.last_sent_at.slice(0, 10) < dayKey;
  });

  const results: Array<{ tenantId: string; sent: boolean; error?: string }> = [];

  for (const row of due) {
    const { fromKey, toKey } = weekBounds(shiftDay(dayKey, -1));
    const periodLabel = ar.performance.weekly.periodLabel
      .replace('{from}', fromKey)
      .replace('{to}', toKey);
    try {
      const { data: mail } = await service()
        .from('platform_report_mail')
        .select('sender_email,connected_at')
        .maybeSingle();
      if (!mail?.connected_at) throw new Error('no_credential');

      const loaded = await loadPayload(service(), row.tenant_id, fromKey, toKey, dayKey);
      const body = renderWeek(loaded.payload, loaded.members, now, periodLabel);
      await sendMail({
        senderEmail: mail.sender_email as string,
        to: row.recipients,
        subject: `${ar.performance.weekly.title} — ${periodLabel}`,
        body,
      });
      await service().from('report_sends').insert({
        tenant_id: row.tenant_id,
        period_from: fromKey,
        period_to: toKey,
        recipients: row.recipients,
        status: 'sent',
      });
      await service()
        .from('report_settings')
        .update({ last_sent_at: new Date().toISOString() })
        .eq('tenant_id', row.tenant_id);
      results.push({ tenantId: row.tenant_id, sent: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await service().from('report_sends').insert({
        tenant_id: row.tenant_id,
        period_from: fromKey,
        period_to: toKey,
        recipients: row.recipients,
        status: 'failed',
        error: message,
      });
      results.push({ tenantId: row.tenant_id, sent: false, error: message });
    }
  }

  return json({ due: due.length, results });
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', {
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers':
          'authorization, x-client-info, apikey, content-type, x-report-tick',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      },
    });
  }

  if (request.headers.get('x-report-tick')) return tick(request);

  const authorization = request.headers.get('Authorization') ?? '';
  if (!authorization.toLowerCase().startsWith('bearer ')) {
    return json({ error: 'unauthorized' }, 401);
  }
  const asCaller = createClient(SUPABASE_URL, SERVICE_ROLE, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  });
  const { data: isAdmin } = await asCaller.rpc('is_platform_admin');

  const body = (await request.json().catch(() => ({}))) as {
    tenantId?: string;
    to?: string;
    action?: string;
  };
  if (!body.tenantId) return json({ error: 'tenantId is required' }, 400);

  // Who may ask for this workspace's report: a platform admin, or a member of the workspace.
  // A test mail goes only to an owner of it: a member cannot make the platform send mail.
  const { data: callerUser } = await asCaller.auth.getUser();
  const callerId = callerUser?.user?.id ?? null;
  let callerRole: string | null = null;
  if (callerId) {
    const { data: membership } = await service()
      .from('memberships')
      .select('role,status')
      .eq('tenant_id', body.tenantId)
      .eq('user_id', callerId)
      .maybeSingle();
    if (membership && membership.status === 'active') callerRole = membership.role as string;
  }
  const isMember = callerRole !== null;
  const isOwner = callerRole === 'owner';
  if (isAdmin !== true && !isMember) return json({ error: 'not_allowed' }, 403);

  if (body.action === 'probe') {
    const { data: mailRow } = await service()
      .from('platform_report_mail')
      .select('sender_email,connected_at')
      .maybeSingle();
    return json({
      platformConnected: Boolean(mailRow?.connected_at),
      senderEmail: (mailRow?.sender_email as string | null) ?? null,
    });
  }

  if (isAdmin !== true && !isOwner) return json({ error: 'not_owner' }, 403);
  if (!body.to) return json({ error: 'to is required' }, 400);

  try {
    const now = new Date();
    const { dayKey } = cairoParts(now);
    const { fromKey, toKey } = weekBounds(shiftDay(dayKey, -1));
    const periodLabel = ar.performance.weekly.periodLabel
      .replace('{from}', fromKey)
      .replace('{to}', toKey);
    const { data: mail } = await service()
      .from('platform_report_mail')
      .select('sender_email,connected_at')
      .maybeSingle();
    if (!mail?.connected_at) return json({ sent: false, error: 'no_credential' }, 409);

    const loaded = await loadPayload(service(), body.tenantId, fromKey, toKey, dayKey);
    const text = renderWeek(loaded.payload, loaded.members, now, periodLabel);
    await sendMail({
      senderEmail: mail.sender_email as string,
      to: [body.to],
      subject: `${ar.performance.weekly.title} — ${periodLabel}`,
      body: text,
    });
    return json({ sent: true, from: mail.sender_email, to: body.to });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return json({ sent: false, error: message }, 502);
  }
});
