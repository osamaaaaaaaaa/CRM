import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../../components/ui/Button';
import { SearchableSelect } from '../../../components/ui/SearchableSelect';
import { useToast } from '../../../components/ui/useToast';
import { usePushAccountingMutation } from '../mutations';
import { arIntegrations } from '../strings';
import { NotConnectedNotice } from './NotConnectedNotice';
import { t } from '../../../i18n';

type Kind = 'customers' | 'invoices' | 'payments';

const KINDS: Kind[] = ['customers', 'invoices', 'payments'];

export function AccountingTab({
  connectedProviders,
  canManage,
  onOpenConnections,
}: {
  connectedProviders: Array<'daftra' | 'qeed'>;
  canManage: boolean;
  onOpenConnections: () => void;
}) {
  const { notify } = useToast();
  const push = usePushAccountingMutation();

  const [provider, setProvider] = useState<'daftra' | 'qeed'>(connectedProviders[0] ?? 'daftra');
  const [kinds, setKinds] = useState<Kind[]>(['customers', 'invoices']);
  const [pushed, setPushed] = useState<Record<string, number> | null>(null);

  const connected = connectedProviders.includes(provider);

  function toggle(kind: Kind) {
    setKinds((prev) =>
      prev.includes(kind) ? prev.filter((item) => item !== kind) : [...prev, kind]
    );
  }

  async function onPush() {
    if (kinds.length === 0) {
      notify(arIntegrations.messages.missingFields);
      return;
    }
    setPushed(null);
    try {
      const result = await push.mutateAsync({ provider, kinds });
      if (result.ok) {
        setPushed(result.pushed);
        notify(arIntegrations.accounting.pushed);
      } else {
        notify(result.error ?? arIntegrations.messages.providerError);
      }
    } catch {
      notify(arIntegrations.messages.providerError);
    }
  }

  return (
    <div className="space-y-4">
      {!connected ? (
        <NotConnectedNotice
          provider={arIntegrations.tabs.accounting}
          onOpenConnections={onOpenConnections}
        />
      ) : null}

      <section className="crm-card rounded-xl p-4 sm:p-5">
        <h3 className="text-sm font-bold text-slate-900">{arIntegrations.accounting.title}</h3>
        <p className="mt-1 text-xs text-slate-500">{arIntegrations.accounting.subtitle}</p>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <SearchableSelect
            label={arIntegrations.payments.provider}
            value={provider}
            options={[
              { value: 'daftra', label: t.integrationsCatalog.daftraName },
              { value: 'qeed', label: 'Qeed' },
            ]}
            disabled={!canManage}
            onChange={(next) => setProvider(next === 'qeed' ? 'qeed' : 'daftra')}
          />
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-slate-700">{arIntegrations.accounting.counts}</p>
            <div className="flex flex-wrap gap-3">
              {KINDS.map((kind) => (
                <label
                  key={kind}
                  className="inline-flex items-center gap-1.5 text-xs text-slate-700"
                >
                  <input
                    type="checkbox"
                    className="h-3.5 w-3.5 accent-blue-600"
                    checked={kinds.includes(kind)}
                    disabled={!canManage}
                    onChange={() => toggle(kind)}
                  />
                  {arIntegrations.accounting.kinds[kind]}
                </label>
              ))}
            </div>
          </div>
        </div>

        <p className="mt-3 rounded-md border border-slate-200 bg-slate-50 p-2 text-xs leading-relaxed text-slate-600">
          {provider === 'daftra'
            ? arIntegrations.accounting.daftraNote
            : arIntegrations.accounting.qeedNote}
        </p>

        {pushed ? (
          <ul className="mt-2 space-y-0.5">
            {Object.entries(pushed).map(([kind, count]) => (
              <li key={kind} className="text-xs text-slate-600">
                {arIntegrations.accounting.kinds[kind as Kind] ?? kind}: {count}
              </li>
            ))}
          </ul>
        ) : null}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <Link to="/accounting" className="text-xs font-medium text-blue-600 underline">
            {arIntegrations.accounting.exportFallback}
          </Link>
          {canManage ? (
            <Button onClick={() => void onPush()} disabled={!connected || push.isPending}>
              {push.isPending ? arIntegrations.accounting.pushing : arIntegrations.accounting.push}
            </Button>
          ) : null}
        </div>
      </section>
    </div>
  );
}
