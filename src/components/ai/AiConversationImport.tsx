import { useState } from 'react';
import { ar } from '../../i18n/ar';
import { AiError, extractFromConversation } from '../../features/ai/client';
import { toLeadPatch, type LeadFormPatch } from '../../features/ai/extract';
import type { AiExtraction } from '../../features/ai/types';
import { formatCityLabel, formatSourceLabel } from '../../lib/options';
import { Button } from '../ui/Button';
import { Textarea } from '../ui/Input';
import { SparkleIcon } from '../ui/Icons';
import { useToast } from '../ui/useToast';

type Panel =
  | { mode: 'idle' }
  | { mode: 'loading' }
  | { mode: 'setup' }
  | { mode: 'error'; message: string }
  | { mode: 'empty' }
  | { mode: 'done'; extraction: AiExtraction };

interface AiConversationImportProps {
  currentNotes: string;
  onApply: (patch: LeadFormPatch) => void;
}

/**
 * «من محادثة» on the lead form: paste a WhatsApp conversation, get the fields
 * the model could read, and fill the form with them. Nothing is saved here; the
 * form's own save button is still the only way a lead is created.
 */
export function AiConversationImport({ currentNotes, onApply }: AiConversationImportProps) {
  const { notify } = useToast();
  const [open, setOpen] = useState(false);
  const [conversation, setConversation] = useState('');
  const [panel, setPanel] = useState<Panel>({ mode: 'idle' });

  const isLoading = panel.mode === 'loading';

  async function extract() {
    const text = conversation.trim();
    if (text.length < 20) {
      setPanel({ mode: 'error', message: ar.ai.extract.tooShort });
      return;
    }

    setPanel({ mode: 'loading' });
    try {
      const extraction = await extractFromConversation(text);
      const { patch, filled } = toLeadPatch(extraction, currentNotes);
      if (filled.length === 0) {
        setPanel({ mode: 'empty' });
        return;
      }
      onApply(patch);
      setPanel({ mode: 'done', extraction });
      notify(ar.ai.extract.appliedToast);
    } catch (error) {
      if (
        error instanceof AiError &&
        (error.code === 'not_configured' || error.code === 'not_deployed')
      ) {
        setPanel({ mode: 'setup' });
        return;
      }
      if (error instanceof AiError && error.code === 'bad_request') {
        setPanel({ mode: 'error', message: ar.ai.extract.tooShort });
        return;
      }
      setPanel({ mode: 'error', message: ar.ai.errors.generic });
    }
  }

  function clearAll() {
    setConversation('');
    setPanel({ mode: 'idle' });
  }

  return (
    <section className="crm-card animate-card-rise rounded-xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-blue-100 bg-blue-50 text-blue-600">
            <SparkleIcon className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-sm font-bold text-slate-900">{ar.ai.extract.title}</h3>
            <p className="text-[11px] text-slate-500">{ar.ai.extract.hint}</p>
          </div>
        </div>
        <Button variant="secondary" size="sm" onClick={() => setOpen((prev) => !prev)}>
          <SparkleIcon />
          {ar.ai.extract.button}
        </Button>
      </div>

      {open ? (
        <div className="space-y-3 border-t border-slate-100 pt-3">
          <Textarea
            id="ai-conversation"
            name="ai-conversation"
            label={ar.ai.extract.inputLabel}
            rows={6}
            maxLength={8000}
            placeholder={ar.ai.extract.placeholder}
            value={conversation}
            onChange={(event) => setConversation(event.target.value)}
          />

          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={clearAll}>
              {ar.ai.extract.clear}
            </Button>
            <Button size="sm" disabled={isLoading} onClick={() => void extract()}>
              <SparkleIcon />
              {isLoading ? ar.ai.loadingExtract : ar.ai.extract.action}
            </Button>
          </div>

          {panel.mode === 'setup' ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1">
              <p className="text-xs font-bold text-slate-700">{ar.ai.setupTitle}</p>
              <p className="text-[11px] leading-relaxed text-slate-600">{ar.ai.setupBody}</p>
            </div>
          ) : null}

          {panel.mode === 'error' ? (
            <p className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-[11px] font-medium text-rose-700">
              {panel.message}
            </p>
          ) : null}

          {panel.mode === 'empty' ? (
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] leading-relaxed text-amber-800">
              {ar.ai.extract.nothingFound}
            </p>
          ) : null}

          {panel.mode === 'done' ? (
            <div className="space-y-2 rounded-lg border border-blue-100 bg-blue-50/60 p-3">
              <p className="text-xs font-bold text-blue-700">{ar.ai.extract.reviewTitle}</p>
              <dl className="grid grid-cols-1 gap-1.5 text-[11px] sm:grid-cols-2">
                <ExtractedRow label={ar.leads.nameLabel} value={panel.extraction.name} />
                <ExtractedRow label={ar.leads.phoneLabel} value={panel.extraction.phone} ltr />
                <ExtractedRow
                  label={ar.leads.sourceLabel}
                  value={
                    panel.extraction.source ? formatSourceLabel(panel.extraction.source) : null
                  }
                />
                <ExtractedRow
                  label={ar.leads.cityLabel}
                  value={panel.extraction.city ? formatCityLabel(panel.extraction.city) : null}
                />
                <ExtractedRow
                  label={ar.leads.expectedAmountLabel}
                  value={panel.extraction.budgetEgp}
                />
                <ExtractedRow
                  label={ar.ai.extract.interestLabel}
                  value={panel.extraction.interest}
                />
              </dl>
              <p className="text-[11px] leading-relaxed text-slate-600">
                {ar.ai.extract.reviewNote}
              </p>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function ExtractedRow({
  label,
  value,
  ltr = false,
}: {
  label: string;
  value: string | null;
  ltr?: boolean;
}) {
  if (!value) return null;
  return (
    <div className="flex items-baseline justify-between gap-2 border-b border-blue-100/70 pb-1">
      <dt className="text-slate-500">{label}</dt>
      <dd className="font-semibold text-slate-800" dir={ltr ? 'ltr' : undefined}>
        {value}
      </dd>
    </div>
  );
}
