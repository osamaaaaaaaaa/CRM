import { useRef, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Sheet } from '../../components/ui/Sheet';
import { ErrorState, LoadingState } from '../../components/ui/StateView';
import { useToast } from '../../components/ui/useToast';
import { fillTemplate } from '../../lib/template';
import { mapErrorToArabic } from '../../lib/errors';
import { useTenantModules } from '../../features/modules/api';
import { INTEGRATIONS, type IntegrationDef } from '../../features/integrations/catalog';
import { AccountingTab } from '../../features/integrations/components/AccountingTab';
import { EtaTab } from '../../features/integrations/components/EtaTab';
import { PaymentsTab } from '../../features/integrations/components/PaymentsTab';
import { WhatsAppTab } from '../../features/integrations/components/WhatsAppTab';
import { requestActivation } from '../../features/integrations/activation';
import { useIntegrationsQuery } from '../../features/integrations/queries';
import { isReady, stateFor } from '../../features/integrations/state';
import { arIntegrations } from '../../features/integrations/strings';
import type { IntegrationState } from '../../features/integrations/types';

const copy = arIntegrations.customer;

/**
 * «الربط والتكاملات», written for the customer who bought the system.
 *
 * Each service says three things and nothing else: what it does for this company, whether it
 * is on, and how to get it turned on. Keys, addresses and provider consoles are not the
 * customer's job, so they are not on this screen at all; the operator connects the account
 * from its own side, and the tools that only work once a service is on stay below the list.
 */
export function IntegrationsPage({ tenantRole }: { tenantRole: string | null }) {
  const query = useIntegrationsQuery();
  const { tenant } = useTenantModules();
  const { notify } = useToast();
  const cardsRef = useRef<HTMLDivElement | null>(null);
  const [requestFor, setRequestFor] = useState<IntegrationDef | null>(null);
  const [sending, setSending] = useState(false);

  const canRequest = tenantRole === 'owner' || tenantRole === 'admin';
  const states = query.data ?? [];
  const whatsapp = stateFor(states, 'whatsapp');
  const paymob = stateFor(states, 'paymob');
  const fawry = stateFor(states, 'fawry');
  const eta = stateFor(states, 'eta');
  const daftra = stateFor(states, 'daftra');
  const qeed = stateFor(states, 'qeed');

  const accountingProviders: Array<'daftra' | 'qeed'> = [];
  if (isReady(daftra)) accountingProviders.push('daftra');
  if (isReady(qeed)) accountingProviders.push('qeed');

  const anyTools = isReady(whatsapp) || isReady(paymob) || isReady(fawry) || isReady(eta);
  const companyName = tenant?.name ?? '';

  function statusOf(state: IntegrationState) {
    if (state.status === 'connected') {
      return { label: copy.statuses.connected, hint: copy.statusHints.connected, tone: 'on' };
    }
    if (state.status === 'error') {
      return { label: copy.statuses.error, hint: copy.statusHints.error, tone: 'warn' };
    }
    return {
      label: copy.statuses.not_connected,
      hint: copy.statusHints.not_connected,
      tone: 'off',
    };
  }

  /** Sends the ask and keeps the copyable text for the channel the customer already uses. */
  async function sendRequest(def: IntegrationDef) {
    setSending(true);
    try {
      await requestActivation(
        def.id,
        fillTemplate(copy.sheet.requestNeed, {
          need: copy.needs[def.id as keyof typeof copy.needs],
        })
      );
      notify(copy.sheet.sent);
      setRequestFor(null);
    } catch {
      notify(copy.sheet.sendFailed);
    } finally {
      setSending(false);
    }
  }

  async function copyRequest(def: IntegrationDef) {
    const lines = [
      fillTemplate(copy.sheet.requestLine, { name: def.name }),
      fillTemplate(copy.sheet.requestCompany, { company: companyName }),
      fillTemplate(copy.sheet.requestNeed, {
        need: copy.needs[def.id as keyof typeof copy.needs],
      }),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      notify(copy.sheet.copied);
    } catch {
      notify(copy.sheet.copyFailed);
    }
  }

  return (
    <section className="mx-auto max-w-6xl space-y-5">
      <header className="space-y-1">
        <h2 className="text-lg font-bold text-slate-900">{copy.title}</h2>
        <p className="text-xs text-slate-500">{copy.subtitle}</p>
      </header>

      <p className="rounded-lg border border-blue-100 bg-blue-50/70 p-3 text-xs leading-relaxed text-blue-900">
        {copy.intro}
      </p>

      {!canRequest ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-800">
          {arIntegrations.readOnlyNotice}
        </p>
      ) : null}

      {query.isLoading ? (
        <LoadingState />
      ) : query.isError ? (
        <ErrorState message={mapErrorToArabic(query.error)} onRetry={() => void query.refetch()} />
      ) : (
        <>
          <div ref={cardsRef} className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {INTEGRATIONS.map((def) => {
              const state = stateFor(states, def.id);
              const status = statusOf(state);
              return (
                <article
                  key={def.id}
                  className="crm-card flex flex-col gap-3 rounded-xl p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900">{def.name}</h3>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                        status.tone === 'on'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : status.tone === 'warn'
                            ? 'border-amber-200 bg-amber-50 text-amber-800'
                            : 'border-slate-200 bg-slate-50 text-slate-500'
                      }`}
                    >
                      {status.label}
                    </span>
                  </div>

                  <p className="text-xs leading-relaxed text-slate-600">
                    {copy.does[def.id as keyof typeof copy.does]}
                  </p>

                  <p className="text-[11px] leading-relaxed text-slate-400">{status.hint}</p>

                  {canRequest ? (
                    <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                      <Button
                        variant={status.tone === 'on' ? 'secondary' : 'primary'}
                        size="sm"
                        onClick={() => setRequestFor(def)}
                      >
                        {status.tone === 'on' ? copy.changeButton : copy.requestButton}
                      </Button>
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>

          {anyTools || accountingProviders.length > 0 ? (
            <div className="space-y-3 pt-2">
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900">{copy.toolsTitle}</h3>
                <p className="text-xs text-slate-500">{copy.toolsHint}</p>
              </div>
              <div className="space-y-4">
                {isReady(whatsapp) ? (
                  <WhatsAppTab
                    connected
                    canManage={canRequest}
                    onOpenConnections={() =>
                      cardsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                    }
                  />
                ) : null}
                {isReady(paymob) || isReady(fawry) ? (
                  <PaymentsTab
                    connected
                    canManage={canRequest}
                    onOpenConnections={() =>
                      cardsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                    }
                  />
                ) : null}
                {isReady(eta) ? (
                  <EtaTab
                    connected
                    canManage={canRequest}
                    onOpenConnections={() =>
                      cardsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                    }
                  />
                ) : null}
                {accountingProviders.length > 0 ? (
                  <AccountingTab
                    connectedProviders={accountingProviders}
                    canManage={canRequest}
                    onOpenConnections={() =>
                      cardsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                    }
                  />
                ) : null}
              </div>
            </div>
          ) : null}
        </>
      )}

      <Sheet
        open={requestFor !== null}
        title={requestFor ? fillTemplate(copy.sheet.title, { name: requestFor.name }) : ''}
        subtitle={requestFor ? copy.does[requestFor.id as keyof typeof copy.does] : undefined}
        onClose={() => setRequestFor(null)}
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                if (requestFor) void copyRequest(requestFor);
              }}
            >
              {copy.sheet.copy}
            </Button>
            <Button
              size="sm"
              disabled={sending}
              onClick={() => {
                if (requestFor) void sendRequest(requestFor);
              }}
            >
              {sending ? copy.sheet.sending : copy.sheet.send}
            </Button>
          </>
        }
      >
        {requestFor ? (
          <div className="space-y-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-slate-700">{copy.needsTitle}</p>
              <p className="text-xs leading-relaxed text-slate-600">
                {copy.needs[requestFor.id as keyof typeof copy.needs]}
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700">{copy.sheet.stepsTitle}</p>
              <ol className="space-y-2">
                {copy.sheet.steps.map((step, index) => (
                  <li key={step} className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-50 text-[11px] font-bold text-blue-600 tabular-nums">
                      {index + 1}
                    </span>
                    <span className="text-xs leading-relaxed text-slate-600">{step}</span>
                  </li>
                ))}
              </ol>
            </div>

            <p className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[11px] leading-relaxed text-slate-500">
              {copy.sheet.noKeys}
            </p>
          </div>
        ) : null}
      </Sheet>
    </section>
  );
}
