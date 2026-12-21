import { useState } from 'react';
import { t } from '../../i18n';
import { fillTemplate } from '../../lib/template';
import { formatCairoDateTime } from '../../lib/format';
import { Button } from '../../components/ui/Button';
import { ErrorState, LoadingState } from '../../components/ui/StateView';
import { mapErrorToArabic } from '../../lib/errors';
import {
  useReportMailProbeQuery,
  useReportSettingsQuery,
  useSaveReportSettingsMutation,
  useTestReportMutation,
} from '../../features/report-settings/queries';
import {
  DEFAULT_REPORT_SETTINGS,
  WEEKDAYS,
  scheduleLine,
  settingsProblem,
  timeLabel,
  type ReportSettings,
} from '../../features/report-settings/types';

const inputClass =
  'h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 shadow-2xs outline-none focus:border-blue-400';

const MINUTE_STEPS = [0, 15, 30, 45];

/**
 * إعدادات تقرير الأسبوع: the owner's form.
 *
 * It is a plain form over `ReportSettings`, so the same component is what the page saves and
 * what a preview renders — there is no second copy of these fields anywhere.
 */
export function ReportEmailSettingsForm({
  settings,
  onChange,
  onSave,
  onTest,
  saving = false,
  testing = false,
  notice,
  error,
}: {
  settings: ReportSettings;
  onChange: (next: ReportSettings) => void;
  onSave: () => void;
  onTest: () => void;
  saving?: boolean;
  testing?: boolean;
  notice?: string | null;
  error?: string | null;
}) {
  const problem = settingsProblem(settings);
  const recipientsText = settings.recipients.join('\n');

  function setRecipients(text: string) {
    onChange({
      ...settings,
      recipients: text
        .split(/[\n,]/)
        .map((email) => email.trim())
        .filter(Boolean),
    });
  }

  return (
    <div className="space-y-4">
      <div className="crm-card rounded-xl p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900">{t.reportEmail.enabled}</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
              {t.reportEmail.enabledHint}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.enabled}
            aria-label={t.reportEmail.enabled}
            onClick={() => onChange({ ...settings, enabled: !settings.enabled })}
            className={`mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
              settings.enabled ? 'border-blue-600 bg-blue-600' : 'border-slate-300 bg-slate-200'
            }`}
          >
            <span
              className={`h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                settings.enabled
                  ? 'translate-x-0.5 rtl:-translate-x-0.5'
                  : 'translate-x-5 rtl:-translate-x-5'
              }`}
            />
          </button>
        </div>
      </div>

      <div className="crm-card rounded-xl p-4">
        <div className="mt-4 space-y-1.5">
          <label className="block text-xs font-semibold text-slate-800" htmlFor="report-recipients">
            {t.reportEmail.recipients}
          </label>
          <textarea
            id="report-recipients"
            dir="ltr"
            rows={3}
            className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 shadow-2xs outline-none focus:border-blue-400"
            value={recipientsText}
            placeholder={t.reportEmail.recipientPlaceholder}
            onChange={(event) => setRecipients(event.target.value)}
          />
          <p className="text-[11px] leading-relaxed text-slate-500">
            {t.reportEmail.recipientsHint}
          </p>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-800" htmlFor="report-day">
              {t.reportEmail.weekday}
            </label>
            <select
              id="report-day"
              className={inputClass}
              value={settings.weekday}
              onChange={(event) => onChange({ ...settings, weekday: Number(event.target.value) })}
            >
              {WEEKDAYS.map((day, index) => (
                <option key={day} value={index}>
                  {day}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-800" htmlFor="report-time">
              {t.reportEmail.time}
            </label>
            <div className="flex items-center gap-1.5">
              <select
                id="report-time"
                className={inputClass}
                value={settings.hour}
                onChange={(event) => onChange({ ...settings, hour: Number(event.target.value) })}
              >
                {Array.from({ length: 24 }, (_, hour) => (
                  <option key={hour} value={hour}>
                    {timeLabel(hour, 0).replace(':00 ', ' ')}
                  </option>
                ))}
              </select>
              <select
                aria-label={t.reportEmail.time}
                className={inputClass}
                value={settings.minute}
                onChange={(event) => onChange({ ...settings, minute: Number(event.target.value) })}
              >
                {MINUTE_STEPS.map((minute) => (
                  <option key={minute} value={minute}>
                    {String(minute).padStart(2, '0')}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <p className="mt-3 rounded-md border border-blue-100 bg-blue-50/70 px-2.5 py-2 text-[11px] leading-relaxed text-blue-800">
          {scheduleLine(settings)}
        </p>
        <p className="mt-1.5 text-[11px] text-slate-500">
          {settings.lastSentAt === null
            ? t.reportEmail.lastNever
            : fillTemplate(t.reportEmail.lastSent, {
                when: formatCairoDateTime(settings.lastSentAt),
              })}
        </p>
      </div>

      <div className="crm-card rounded-xl p-4">
        <p className="text-[11px] leading-relaxed text-slate-600">{t.reportEmail.bodyNote}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button onClick={onSave} disabled={saving || problem !== null}>
            {t.reportEmail.save}
          </Button>
          <Button variant="secondary" onClick={onTest} disabled={testing || problem !== null}>
            {testing ? t.reportEmail.testSending : t.reportEmail.testSend}
          </Button>
        </div>
        {problem ? <p className="mt-2 text-[11px] font-semibold text-rose-600">{problem}</p> : null}
        {error ? <p className="mt-2 text-[11px] font-semibold text-rose-600">{error}</p> : null}
        {notice ? (
          <p className="mt-2 text-[11px] font-semibold text-emerald-700">{notice}</p>
        ) : null}
      </div>
    </div>
  );
}

/** The page: the owner's form over the workspace's settings row. */
export function ReportEmailSettingsPage({ tenantId }: { tenantId: string | null }) {
  const settingsQuery = useReportSettingsQuery(tenantId);
  const saveMutation = useSaveReportSettingsMutation();
  const probeQuery = useReportMailProbeQuery(tenantId);
  const testMutation = useTestReportMutation();
  const [draft, setDraft] = useState<ReportSettings>(DEFAULT_REPORT_SETTINGS);
  const [touched, setTouched] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loaded = settingsQuery.data?.settings;
  const settings = touched || !loaded ? draft : loaded;

  function change(next: ReportSettings) {
    setTouched(true);
    setNotice(null);
    setError(null);
    setDraft(next);
  }

  if (settingsQuery.isLoading) return <LoadingState />;
  if (settingsQuery.isError) {
    return (
      <ErrorState
        message={mapErrorToArabic(settingsQuery.error)}
        onRetry={() => void settingsQuery.refetch()}
      />
    );
  }

  const available = settingsQuery.data?.available ?? false;

  function save() {
    if (!tenantId) {
      setError(t.reportEmail.notOnServer);
      return;
    }
    setNotice(null);
    setError(null);
    saveMutation.mutate(
      { tenantId, settings },
      {
        onSuccess: () => {
          setTouched(false);
          setNotice(t.reportEmail.saved);
        },
        onError: (mutationError) => setError(mapErrorToArabic(mutationError)),
      }
    );
  }

  function sendTest() {
    const to = settings.recipients[0];
    if (!tenantId || !to) {
      setError(t.reportEmail.errorRecipients);
      return;
    }
    setNotice(null);
    setError(null);
    testMutation.mutate(
      { tenantId, to },
      {
        onSuccess: () => setNotice(fillTemplate(t.reportEmail.testSent, { to })),
        onError: () => setError(t.reportEmail.testFailed),
      }
    );
  }

  const platformConnected = probeQuery.data?.platformConnected ?? null;
  const platformSender = probeQuery.data?.senderEmail ?? null;

  return (
    <section className="mx-auto max-w-3xl space-y-4">
      <div>
        <h1 className="text-lg font-bold text-slate-900">{t.reportEmail.title}</h1>
        <p className="text-xs text-slate-500">{t.reportEmail.subtitle}</p>
      </div>
      {available ? null : (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-[11px] leading-relaxed font-medium text-amber-800">
          {t.reportEmail.notOnServer}
        </div>
      )}
      {platformConnected === false ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-[11px] leading-relaxed font-medium text-amber-800">
          {t.reportEmail.platformNotConnected}
        </div>
      ) : null}
      {platformConnected === true && platformSender ? (
        <p className="text-[11px] text-slate-500">
          {fillTemplate(t.reportEmail.platformSender, { email: platformSender })}
        </p>
      ) : null}
      <ReportEmailSettingsForm
        settings={settings}
        onChange={change}
        onSave={save}
        onTest={sendTest}
        saving={saveMutation.isPending || !available}
        testing={testMutation.isPending || platformConnected === false}
        notice={notice}
        error={error}
      />
    </section>
  );
}
