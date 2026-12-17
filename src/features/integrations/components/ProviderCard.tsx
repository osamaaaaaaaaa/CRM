import { useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { Input } from '../../../components/ui/Input';
import { SearchableSelect } from '../../../components/ui/SearchableSelect';
import { useToast } from '../../../components/ui/useToast';
import { supabaseUrl } from '../../../lib/supabase';
import { configDefaults, missingRequiredFields, type IntegrationDef } from '../catalog';
import { IntegrationError } from '../client';
import {
  useDisconnectIntegrationMutation,
  useSaveIntegrationMutation,
  useTestIntegrationMutation,
} from '../mutations';
import { hasSavedSecrets } from '../state';
import { arIntegrations } from '../strings';
import type { IntegrationState } from '../types';
import { StatusPill } from './StatusPill';

function messageFor(error: unknown): string {
  if (error instanceof IntegrationError) {
    switch (error.code) {
      case 'not_deployed':
        return arIntegrations.messages.notDeployed;
      case 'unauthorized':
        return arIntegrations.messages.unauthorized;
      case 'forbidden':
        return arIntegrations.messages.forbidden;
      case 'not_connected':
        return arIntegrations.messages.notConnected;
      case 'network':
        return arIntegrations.messages.network;
      case 'timeout':
        return arIntegrations.messages.timeout;
      case 'bad_request':
        return arIntegrations.messages.missingFields;
      default:
        return error.message || arIntegrations.messages.providerError;
    }
  }
  return arIntegrations.messages.unknown;
}

export function ProviderCard({
  def,
  state,
  canManage,
}: {
  def: IntegrationDef;
  state: IntegrationState;
  canManage: boolean;
}) {
  const { notify } = useToast();
  const save = useSaveIntegrationMutation();
  const test = useTestIntegrationMutation();
  const disconnect = useDisconnectIntegrationMutation();

  const [config, setConfig] = useState<Record<string, string>>(() =>
    configDefaults(def, state.config)
  );
  const [secrets, setSecrets] = useState<Record<string, string>>({});
  const [missingKeys, setMissingKeys] = useState<string[]>([]);
  const [confirming, setConfirming] = useState(false);
  const [copied, setCopied] = useState(false);

  const savedSecrets = hasSavedSecrets(state);
  const webhookUrl = def.webhook
    ? `${supabaseUrl}/functions/v1/integrations?webhook=${def.webhook}`
    : null;

  async function onSave() {
    const missing = missingRequiredFields(def, config, secrets, state.secretHints);
    setMissingKeys(missing.map((field) => field.key));
    if (missing.length > 0) {
      notify(arIntegrations.messages.missingFields);
      return;
    }
    try {
      await save.mutateAsync({ provider: def.id, config, secrets });
      setSecrets({});
      notify(arIntegrations.messages.saved);
    } catch (error) {
      notify(messageFor(error));
    }
  }

  async function onTest() {
    try {
      const result = await test.mutateAsync(def.id);
      if (result.ok) {
        notify(arIntegrations.messages.tested);
      } else {
        notify(
          `${arIntegrations.messages.testFailed} ${result.detail ?? result.message ?? ''}`.trim()
        );
      }
    } catch (error) {
      notify(messageFor(error));
    }
  }

  async function onDisconnect() {
    try {
      await disconnect.mutateAsync(def.id);
      setConfirming(false);
      setSecrets({});
      notify(arIntegrations.messages.disconnected);
    } catch (error) {
      setConfirming(false);
      notify(messageFor(error));
    }
  }

  async function onCopy() {
    if (!webhookUrl) return;
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <article className="crm-card animate-card-rise rounded-xl p-4 sm:p-5">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-slate-900">{def.name}</h3>
          <p className="text-xs text-slate-500">{def.vendor}</p>
        </div>
        <StatusPill status={state.status} />
      </header>

      <p className="mt-2 text-xs leading-relaxed text-slate-600">{def.summary}</p>

      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {def.config.map((field) => {
          const error = missingKeys.includes(field.key)
            ? arIntegrations.fields.requiredMark
            : undefined;
          if (field.kind === 'select') {
            return (
              <SearchableSelect
                key={field.key}
                label={field.label}
                value={config[field.key] ?? ''}
                options={field.options ?? []}
                disabled={!canManage}
                error={error}
                onChange={(next) => setConfig((prev) => ({ ...prev, [field.key]: next }))}
              />
            );
          }
          return (
            <div key={field.key} className="space-y-1">
              <Input
                label={field.label}
                dir={field.ltr ? 'ltr' : undefined}
                placeholder={field.placeholder}
                value={config[field.key] ?? ''}
                disabled={!canManage}
                error={error}
                onChange={(event) =>
                  setConfig((prev) => ({ ...prev, [field.key]: event.target.value }))
                }
              />
              {field.help ? <p className="text-xs text-slate-400">{field.help}</p> : null}
            </div>
          );
        })}

        {def.secrets.map((field) => {
          const hint = state.secretHints[field.key];
          const error = missingKeys.includes(field.key)
            ? arIntegrations.fields.requiredMark
            : undefined;
          return (
            <div key={field.key} className="space-y-1">
              <Input
                label={field.label}
                type="password"
                dir={field.ltr ? 'ltr' : undefined}
                autoComplete="new-password"
                placeholder={
                  hint ? arIntegrations.fields.replaceHint : arIntegrations.fields.enterSecret
                }
                value={secrets[field.key] ?? ''}
                disabled={!canManage}
                error={error}
                onChange={(event) =>
                  setSecrets((prev) => ({ ...prev, [field.key]: event.target.value }))
                }
              />
              <p className="text-xs text-slate-400">
                {hint
                  ? `${arIntegrations.fields.savedHint} ${hint}`
                  : arIntegrations.fields.secretHelp}
              </p>
            </div>
          );
        })}
      </div>

      <div className="mt-3 space-y-1">
        <p className="text-xs font-medium text-slate-700">
          {arIntegrations.connections.featuresTitle}
        </p>
        <ul className="space-y-0.5">
          {def.features.map((feature) => (
            <li key={feature} className="text-xs leading-relaxed text-slate-600">
              • {feature}
            </li>
          ))}
        </ul>
      </div>

      <p className="mt-3 rounded-md border border-amber-200 bg-amber-50 p-2 text-xs leading-relaxed text-amber-800">
        {arIntegrations.connections.needsTitle}: {def.needs}
      </p>

      {webhookUrl ? (
        <div className="mt-3 space-y-1">
          <p className="text-xs font-medium text-slate-700">
            {arIntegrations.connections.webhookTitle}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <code
              dir="ltr"
              className="min-w-0 flex-1 truncate rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs text-slate-600"
            >
              {webhookUrl}
            </code>
            <Button variant="secondary" size="sm" onClick={() => void onCopy()}>
              {copied ? arIntegrations.actions.copied : arIntegrations.actions.copy}
            </Button>
          </div>
          <p className="text-xs text-slate-400">{arIntegrations.connections.webhookHelp}</p>
        </div>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
        {canManage ? (
          <>
            <Button size="sm" onClick={() => void onSave()} disabled={save.isPending}>
              {save.isPending ? arIntegrations.actions.saving : arIntegrations.actions.save}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void onTest()}
              disabled={test.isPending || !savedSecrets}
            >
              {test.isPending ? arIntegrations.actions.testing : arIntegrations.actions.test}
            </Button>
            {savedSecrets ? (
              <Button variant="danger" size="sm" onClick={() => setConfirming(true)}>
                {arIntegrations.actions.disconnect}
              </Button>
            ) : null}
          </>
        ) : (
          <p className="text-xs text-slate-500">{arIntegrations.readOnlyNotice}</p>
        )}
      </div>

      <div className="mt-2 space-y-1">
        <p className="text-xs text-slate-500">
          {arIntegrations.connections.lastOk}:{' '}
          {state.lastOkAt
            ? state.lastOkAt.slice(0, 16).replace('T', ' ')
            : arIntegrations.connections.never}
        </p>
        {state.lastError ? (
          <p className="break-words text-xs text-rose-600">
            {arIntegrations.connections.lastError}: {state.lastError}
          </p>
        ) : null}
      </div>

      <ConfirmDialog
        open={confirming}
        title={arIntegrations.actions.disconnect}
        message={arIntegrations.actions.disconnectConfirm}
        confirmLabel={arIntegrations.actions.disconnect}
        isPending={disconnect.isPending}
        onConfirm={() => void onDisconnect()}
        onCancel={() => setConfirming(false)}
      />
    </article>
  );
}
