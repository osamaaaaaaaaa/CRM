import { useState, type FormEvent } from 'react';
import { t } from '../../i18n';
import { fillTemplate } from '../../lib/template';
import { formatCairoDateTime } from '../../lib/format';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import {
  useClearReportMailMutation,
  useReportMailQuery,
  useSaveReportMailMutation,
} from '../../features/platform-mail/queries';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { useToast } from '../../components/ui/useToast';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';

/**
 * إرسال التقارير في كونسول المنصة: one connection for every report the platform sends.
 *
 * The screen shows the state of the credential, never the credential. What is typed here goes
 * to the function once, is encrypted there, and is not readable from this screen again: a
 * client select on the table returns nothing, and the function answers with state only.
 */
export function PlatformReportsPage() {
  const mailQuery = useReportMailQuery();
  const saveMutation = useSaveReportMailMutation();
  const clearMutation = useClearReportMailMutation();
  const { notify } = useToast();
  const [senderEmail, setSenderEmail] = useState('');
  const [secret, setSecret] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  if (mailQuery.isLoading) return <LoadingState />;
  if (mailQuery.isError) {
    if (isPermissionError(mailQuery.error)) return <NoPermissionState />;
    return (
      <ErrorState
        message={mapErrorToArabic(mailQuery.error)}
        onRetry={() => void mailQuery.refetch()}
      />
    );
  }

  const mail = mailQuery.data;
  const connected = Boolean(mail?.connected);
  const providerLabel =
    mail?.provider === 'gmail_smtp'
      ? t.platform.reportMail.providerGmail
      : mail?.provider === 'gmail_oauth'
        ? t.platform.reportMail.providerGmail
        : mail?.provider === 'api_key'
          ? t.platform.reportMail.providerKey
          : null;

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    const email = senderEmail.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      setFormError(t.platform.reportMail.senderInvalid);
      return;
    }
    if (secret.trim().length < 8) {
      setFormError(t.platform.reportMail.secretInvalid);
      return;
    }
    saveMutation.mutate(
      { provider: 'gmail_smtp', senderEmail: email, secret: secret.trim() },
      {
        onSuccess: () => {
          setSecret('');
          notify(t.platform.reportMail.saved);
        },
        onError: () => setFormError(t.platform.reportMail.saveFailed),
      }
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-sm font-bold text-slate-900">{t.platform.reportMail.title}</h2>
        <p className="text-[11px] text-slate-500">{t.platform.reportMail.subtitle}</p>
      </div>

      <div className="crm-card rounded-xl p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <p className="text-xs font-semibold text-slate-800">
              {t.platform.reportMail.providerLabel}
            </p>
            <p className="text-sm font-bold text-slate-900">
              {providerLabel ?? t.platform.reportMail.stateMissing}
            </p>
            {mail?.senderEmail ? (
              <p className="text-[11px] text-slate-600" dir="ltr">
                {t.platform.reportMail.senderLabel}: {mail.senderEmail}
              </p>
            ) : null}
            {mail?.updatedAt ? (
              <p className="text-[11px] text-slate-500">
                {fillTemplate(t.platform.reportMail.updatedLabel, {
                  when: formatCairoDateTime(mail.updatedAt),
                })}
              </p>
            ) : null}
          </div>
          <span
            className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-bold ${
              connected
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-amber-200 bg-amber-50 text-amber-700'
            }`}
          >
            {connected ? t.platform.reportMail.stateConnected : t.platform.reportMail.stateMissing}
          </span>
        </div>
        <p className="mt-3 border-t border-slate-100 pt-2.5 text-[11px] leading-relaxed text-slate-500">
          {t.platform.reportMail.secretNote}
        </p>
      </div>

      <form
        className="crm-card space-y-3 rounded-xl border-t-3 border-t-blue-500 p-4"
        onSubmit={onSubmit}
      >
        <div className="space-y-1">
          <Input
            label={t.platform.reportMail.senderField}
            name="senderEmail"
            type="email"
            dir="ltr"
            autoComplete="off"
            placeholder={t.platform.reportMail.senderPlaceholder}
            value={senderEmail}
            onChange={(event) => setSenderEmail(event.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Input
            label={t.platform.reportMail.secretField}
            name="secret"
            type="password"
            dir="ltr"
            autoComplete="new-password"
            value={secret}
            onChange={(event) => setSecret(event.target.value)}
          />
          <p className="text-[11px] leading-relaxed text-slate-500">
            {t.platform.reportMail.secretHint}
          </p>
        </div>
        {formError ? <p className="text-xs text-rose-600">{formError}</p> : null}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="sm" disabled={saveMutation.isPending}>
            {saveMutation.isPending ? t.platform.reportMail.saving : t.platform.reportMail.save}
          </Button>
          {connected ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={clearMutation.isPending}
              onClick={() =>
                clearMutation.mutate(undefined, {
                  onSuccess: () => notify(t.platform.reportMail.cleared),
                  onError: () => setFormError(t.platform.reportMail.clearFailed),
                })
              }
            >
              {clearMutation.isPending
                ? t.platform.reportMail.clearing
                : t.platform.reportMail.clear}
            </Button>
          ) : null}
        </div>
      </form>

      <p className="text-[11px] leading-relaxed text-slate-400">
        {t.platform.reportMail.tenantNote}
      </p>
    </div>
  );
}
