import { useState } from 'react';
import { ar } from '../../i18n/ar';
import { AiError, draftFollowUp, summarizeRecord } from '../../features/ai/client';
import { useAiStatusQuery } from '../../features/ai/queries';
import type { AiFollowUp, AiRecordSnapshot, AiSummary } from '../../features/ai/types';
import { Button } from '../ui/Button';
import { CopyIcon, SparkleIcon, WhatsAppIcon } from '../ui/Icons';
import { useToast } from '../ui/useToast';

type AssistKind = 'summary' | 'followup';

type Panel =
  | { mode: 'idle' }
  | { mode: 'loading'; kind: AssistKind }
  | { mode: 'summary'; data: AiSummary }
  | { mode: 'followup'; data: AiFollowUp }
  | { mode: 'setup' }
  | { mode: 'error'; message: string };

interface AiAssistCardProps {
  record: AiRecordSnapshot;
}

function panelForError(error: unknown): Panel {
  if (error instanceof AiError) {
    if (error.code === 'not_configured' || error.code === 'not_deployed') {
      return { mode: 'setup' };
    }
    if (error.code === 'timeout') return { mode: 'error', message: ar.ai.errors.timeout };
    if (error.code === 'unauthorized') return { mode: 'error', message: ar.ai.errors.unauthorized };
    if (error.code === 'network') return { mode: 'error', message: ar.ai.errors.network };
  }
  return { mode: 'error', message: ar.ai.errors.generic };
}

/**
 * «لخّص» and «اكتب متابعة» on a lead or a deal page. The result opens in a panel
 * under the buttons; when the edge function has no provider key the panel says
 * so plainly and the rest of the page is untouched.
 */
export function AiAssistCard({ record }: AiAssistCardProps) {
  const { notify } = useToast();
  const statusQuery = useAiStatusQuery();
  const [panel, setPanel] = useState<Panel>({ mode: 'idle' });

  const isConfigured = statusQuery.data?.configured === true;
  const isLoading = panel.mode === 'loading';

  async function run(kind: AssistKind) {
    setPanel({ mode: 'loading', kind });
    try {
      if (kind === 'summary') {
        setPanel({ mode: 'summary', data: await summarizeRecord(record) });
      } else {
        setPanel({ mode: 'followup', data: await draftFollowUp(record) });
      }
    } catch (error) {
      setPanel(panelForError(error));
    }
  }

  async function copyMessage(message: string) {
    try {
      await navigator.clipboard.writeText(message);
      notify(ar.ai.toastCopied);
    } catch {
      notify(ar.ai.toastCopyFailed);
    }
  }

  return (
    <section className="crm-card animate-card-rise rounded-xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-blue-100 bg-blue-50 text-blue-600">
            <SparkleIcon className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-sm font-bold text-slate-900">{ar.ai.cardTitle}</h3>
            <p className="text-[11px] text-slate-500">{ar.ai.cardHint}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" disabled={isLoading} onClick={() => void run('summary')}>
            <SparkleIcon />
            {ar.ai.summarize}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={isLoading}
            onClick={() => void run('followup')}
          >
            <WhatsAppIcon />
            {ar.ai.followup}
          </Button>
        </div>
      </div>

      {statusQuery.data && !isConfigured ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] leading-relaxed text-amber-800">
          {ar.ai.setupInline}
        </p>
      ) : null}

      {panel.mode === 'loading' ? (
        <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
          <p className="text-[11px] font-medium text-slate-500">
            {panel.kind === 'summary' ? ar.ai.loadingSummary : ar.ai.loadingFollowup}
          </p>
          <div className="h-3 w-3/4 rounded-md animate-shimmer" />
          <div className="h-3 w-full rounded-md animate-shimmer" />
          <div className="h-3 w-2/3 rounded-md animate-shimmer" />
        </div>
      ) : null}

      {panel.mode === 'summary' ? (
        <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-3.5">
          <h4 className="text-xs font-bold text-slate-500">{ar.ai.summaryTitle}</h4>
          <p className="text-sm leading-relaxed text-slate-800">{panel.data.summary}</p>
          <div className="rounded-lg border border-blue-100 bg-blue-50/70 p-3 space-y-1">
            <p className="text-[11px] font-semibold text-blue-700">{ar.ai.nextStepLabel}</p>
            <p className="text-sm font-medium text-slate-900">{panel.data.nextStep}</p>
            {panel.data.why ? (
              <p className="text-[11px] leading-relaxed text-slate-600">{panel.data.why}</p>
            ) : null}
          </div>
        </div>
      ) : null}

      {panel.mode === 'followup' ? (
        <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-bold text-slate-500">{ar.ai.followupTitle}</h4>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void copyMessage(panel.data.message)}
            >
              <CopyIcon />
              {ar.ai.copyButton}
            </Button>
          </div>
          <p className="rounded-lg border border-emerald-100 bg-emerald-50/60 p-3 text-sm leading-relaxed whitespace-pre-wrap text-slate-800">
            {panel.data.message}
          </p>
        </div>
      ) : null}

      {panel.mode === 'setup' ? (
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-1">
          <p className="text-xs font-bold text-slate-700">{ar.ai.setupTitle}</p>
          <p className="text-[11px] leading-relaxed text-slate-600">{ar.ai.setupBody}</p>
        </div>
      ) : null}

      {panel.mode === 'error' ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3">
          <p className="text-[11px] font-medium text-rose-700">{panel.message}</p>
          <Button variant="secondary" size="sm" onClick={() => setPanel({ mode: 'idle' })}>
            {ar.ai.dismiss}
          </Button>
        </div>
      ) : null}
    </section>
  );
}
