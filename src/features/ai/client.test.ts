import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));

vi.mock('../../lib/supabase', () => ({
  supabase: { auth: { getSession } },
  supabaseUrl: 'https://project.supabase.co',
  supabasePublishableKey: 'sb_publishable_test',
}));

import {
  AiError,
  draftFollowUp,
  extractFromConversation,
  fetchAiStatus,
  summarizeRecord,
} from './client';
import type { AiRecordSnapshot } from './types';

const RECORD: AiRecordSnapshot = {
  kind: 'lead',
  name: 'أحمد سمير',
  company: 'النور للتوريدات',
  jobTitle: null,
  phone: '+201012345678',
  email: null,
  source: 'واتساب مباشر',
  stage: 'تم التواصل',
  priority: 'متوسطة',
  amount: '25,000 ج.م',
  createdAt: '15 ديسمبر 2026',
  nextFollowUp: null,
  daysOpen: 3,
  notes: null,
  activities: [],
};

function respond(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset();
  getSession.mockReset();
  getSession.mockResolvedValue({ data: { session: { access_token: 'jwt-token' } } });
});

describe('ai client', () => {
  it('reports whether the function has a provider key', async () => {
    fetchMock.mockResolvedValue(
      respond({ ok: true, configured: true, provider: 'gemini', model: 'gemini-4-hydrogen' })
    );

    await expect(fetchAiStatus()).resolves.toEqual({
      configured: true,
      provider: 'gemini',
      model: 'gemini-4-hydrogen',
    });

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://project.supabase.co/functions/v1/ai-assist');
    expect(init.method).toBe('POST');
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer jwt-token');
    expect(headers.apikey).toBe('sb_publishable_test');
    expect(JSON.parse(String(init.body))).toEqual({ action: 'status' });
  });

  it('reads a summary and sends the record with the call', async () => {
    fetchMock.mockResolvedValue(
      respond({
        ok: true,
        data: { summary: 'ملخص', next_step: 'اتصل بيه', why: 'بقاله أسبوع' },
      })
    );

    await expect(summarizeRecord(RECORD)).resolves.toEqual({
      summary: 'ملخص',
      nextStep: 'اتصل بيه',
      why: 'بقاله أسبوع',
    });

    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(JSON.parse(String(init.body))).toEqual({ action: 'summarize', record: RECORD });
  });

  it('reads a follow-up draft', async () => {
    fetchMock.mockResolvedValue(respond({ ok: true, data: { message: 'أهلاً يا فندم' } }));
    await expect(draftFollowUp(RECORD)).resolves.toEqual({ message: 'أهلاً يا فندم' });
  });

  it('maps extracted fields out of the response', async () => {
    fetchMock.mockResolvedValue(
      respond({
        ok: true,
        data: {
          name: 'سارة',
          company: '',
          job_title: 'مديرة',
          phone: '+201000000000',
          email: '',
          source: 'whatsapp',
          city: 'cairo',
          interest: 'عايزة عرض سعر',
          budget_egp: '9000',
        },
      })
    );

    await expect(extractFromConversation('محادثة طويلة بما يكفي للاختبار هنا')).resolves.toEqual({
      name: 'سارة',
      company: null,
      jobTitle: 'مديرة',
      phone: '+201000000000',
      email: null,
      source: 'whatsapp',
      city: 'cairo',
      interest: 'عايزة عرض سعر',
      budgetEgp: '9000',
    });
  });

  it('treats a missing function as not deployed', async () => {
    fetchMock.mockResolvedValue(respond({ code: 'NOT_FOUND' }, 404));
    await expect(fetchAiStatus()).rejects.toMatchObject({ code: 'not_deployed' });
  });

  it('surfaces an unconfigured function as not_configured', async () => {
    fetchMock.mockResolvedValue(respond({ ok: false, code: 'not_configured' }, 200));
    await expect(summarizeRecord(RECORD)).rejects.toMatchObject({ code: 'not_configured' });
  });

  it('rejects a summary without a next step', async () => {
    fetchMock.mockResolvedValue(respond({ ok: true, data: { summary: 'ملخص بس' } }));
    await expect(summarizeRecord(RECORD)).rejects.toBeInstanceOf(AiError);
  });

  it('does not call the network without a session', async () => {
    getSession.mockResolvedValue({ data: { session: null } });
    await expect(fetchAiStatus()).rejects.toMatchObject({ code: 'unauthorized' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reports a dropped connection as network', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(fetchAiStatus()).rejects.toMatchObject({ code: 'network' });
  });

  it('reports a slow provider as timeout', async () => {
    fetchMock.mockRejectedValue(new DOMException('Aborted', 'AbortError'));
    await expect(summarizeRecord(RECORD)).rejects.toMatchObject({ code: 'timeout' });
  });

  it('reports a provider failure with its code', async () => {
    fetchMock.mockResolvedValue(respond({ ok: false, code: 'provider_error' }, 502));
    await expect(draftFollowUp(RECORD)).rejects.toMatchObject({ code: 'provider_error' });
  });
});
