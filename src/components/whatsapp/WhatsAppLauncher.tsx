import { useState } from 'react';
import { ar } from '../../i18n/ar';
import { AiError, draftFollowUp } from '../../features/ai/client';
import { useAiStatusQuery } from '../../features/ai/queries';
import type { AiRecordSnapshot } from '../../features/ai/types';
import { useCreateActivityMutation } from '../../features/activities/mutations';
import { useActiveTenantQuery } from '../../features/settings/api';
import { buildWhatsAppLink, resolveWhatsAppPhone } from '../../features/whatsapp/link';
import { buildWhatsAppActivity } from '../../features/whatsapp/log';
import {
  buildTemplateContext,
  defaultTemplateKey,
  templateBody,
  templateLabel,
  WHATSAPP_TEMPLATE_KEYS,
} from '../../features/whatsapp/templates';
import type { WhatsAppTarget, WhatsAppTemplateKey } from '../../features/whatsapp/types';
import { Button } from '../ui/Button';
import { Textarea } from '../ui/Input';
import { SparkleIcon, WhatsAppIcon } from '../ui/Icons';
import { useToast } from '../ui/useToast';

interface WhatsAppLauncherProps {
  target: WhatsAppTarget;
  /** The lead or deal snapshot the AI assist drafts from; null hides that option. */
  aiRecord: AiRecordSnapshot | null;
  /**
   * The wording this row's state calls for, so the panel opens on the message the person
   * actually needs to send. The picker still lets them change it.
   */
  initialTemplateKey?: WhatsAppTemplateKey;
}

function aiErrorMessage(error: unknown): string {
  if (error instanceof AiError) {
    if (error.code === 'not_configured' || error.code === 'not_deployed') {
      return ar.ai.setupInline;
    }
    if (error.code === 'timeout') return ar.ai.errors.timeout;
    if (error.code === 'unauthorized') return ar.ai.errors.unauthorized;
    if (error.code === 'network') return ar.ai.errors.network;
  }
  return ar.ai.errors.generic;
}

/**
 * WhatsApp on a lead, a deal or an invoice: a template picker, an editable
 * message, and a `wa.me` click-to-chat link that carries the text. Opening the
 * link logs the message as a completed `whatsapp` activity on the record, so
 * the follow-up history stays true. No Meta Business account is involved.
 */
export function WhatsAppLauncher({ target, aiRecord, initialTemplateKey }: WhatsAppLauncherProps) {
  const { notify } = useToast();
  const createActivity = useCreateActivityMutation();
  const statusQuery = useAiStatusQuery();
  const tenantQuery = useActiveTenantQuery();

  const [open, setOpen] = useState(false);
  const [templateKey, setTemplateKey] = useState<WhatsAppTemplateKey>(
    () => initialTemplateKey ?? defaultTemplateKey(target)
  );
  /** Null until he edits: the body then follows the template and the record. */
  const [draft, setDraft] = useState<string | null>(null);
  const [aiPending, setAiPending] = useState(false);
  const [panelError, setPanelError] = useState<string | null>(null);

  const context = buildTemplateContext(target, tenantQuery.data?.name ?? null);
  const message = draft ?? templateBody(templateKey, context);
  const phone = resolveWhatsAppPhone(target.phones);
  const aiReady = aiRecord !== null && statusQuery.data?.configured === true;

  function chooseTemplate(key: WhatsAppTemplateKey) {
    setTemplateKey(key);
    setDraft(null);
    setPanelError(null);
  }

  async function draftWithAi() {
    if (!aiRecord) return;
    setAiPending(true);
    setPanelError(null);
    try {
      const result = await draftFollowUp(aiRecord);
      setDraft(result.message);
    } catch (error) {
      setPanelError(aiErrorMessage(error));
    } finally {
      setAiPending(false);
    }
  }

  function openWhatsApp() {
    const link = buildWhatsAppLink({ phones: target.phones, message });
    if (!link.ok) {
      setPanelError(ar.whatsapp.reasons[link.reason]);
      return;
    }

    setPanelError(null);
    window.open(link.url, '_blank', 'noopener,noreferrer');

    createActivity.mutate(buildWhatsAppActivity(target, message), {
      onSuccess: () => {
        notify(ar.whatsapp.toastLogged);
        setOpen(false);
        setDraft(null);
      },
      onError: () => notify(ar.whatsapp.toastLogFailed),
    });
  }

  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen((prev) => !prev)}>
        <WhatsAppIcon />
        {ar.whatsapp.action}
      </Button>

      {open ? (
        <div className="crm-card animate-popover-in basis-full space-y-4 rounded-xl border-blue-200 bg-blue-50/30 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-blue-700">{ar.whatsapp.panelTitle}</h3>
              <p className="mt-0.5 text-[11px] text-slate-500">{ar.whatsapp.panelHint}</p>
            </div>
            {phone.ok ? (
              <span
                className="inline-flex h-7 items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 text-[11px] font-semibold text-emerald-700"
                dir="ltr"
              >
                <WhatsAppIcon className="h-3.5 w-3.5" />
                {phone.phone}
              </span>
            ) : (
              <span className="inline-flex items-center rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800">
                {ar.whatsapp.reasons[phone.reason]}
              </span>
            )}
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-semibold text-slate-500">{ar.whatsapp.templatesTitle}</p>
            <div className="flex flex-wrap gap-2">
              {WHATSAPP_TEMPLATE_KEYS.map((key) => {
                const isSelected = key === templateKey;
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => chooseTemplate(key)}
                    className={`inline-flex h-8 items-center rounded-lg border px-3 text-xs transition-all active:scale-95 cursor-pointer ${
                      isSelected
                        ? 'border-blue-600 bg-blue-600 font-semibold text-white shadow-sm shadow-blue-600/20'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700'
                    }`}
                  >
                    {templateLabel(key)}
                  </button>
                );
              })}
            </div>
          </div>

          <Textarea
            label={ar.whatsapp.messageLabel}
            rows={6}
            value={message}
            onChange={(event) => setDraft(event.target.value)}
          />
          <p className="-mt-2 text-[11px] text-slate-400">{ar.whatsapp.editHint}</p>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {aiReady ? (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={aiPending}
                  onClick={() => void draftWithAi()}
                >
                  <SparkleIcon />
                  {aiPending ? ar.whatsapp.aiLoading : ar.whatsapp.aiButton}
                </Button>
              ) : null}
              <span className="text-[11px] text-slate-400">{ar.whatsapp.templateSwapHint}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => setOpen(false)}>
                {ar.whatsapp.cancelButton}
              </Button>
              <Button size="sm" disabled={createActivity.isPending} onClick={openWhatsApp}>
                <WhatsAppIcon />
                {ar.whatsapp.openButton}
              </Button>
            </div>
          </div>

          {panelError ? (
            <p className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-[11px] font-medium text-rose-700">
              {panelError}
            </p>
          ) : null}

          <p className="text-[11px] leading-relaxed text-slate-400">
            {aiRecord === null
              ? `${ar.whatsapp.logHint} ${ar.whatsapp.aiUnavailable}`
              : ar.whatsapp.logHint}
          </p>
        </div>
      ) : null}
    </>
  );
}
