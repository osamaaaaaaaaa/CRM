import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import { formatCairoDateTime } from '../../lib/format';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import {
  PORTAL_KEYS,
  PORTAL_REQUIREMENTS,
  type PortalKey,
} from '../../features/portals/connectors';
import {
  usePortalConnectionsQuery,
  useConnectPortalMutation,
  useDisconnectPortalMutation,
} from '../../features/portals/queries';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { ArrowBackIcon, CheckIcon, TrashIcon } from '../../components/ui/Icons';
import { useToast } from '../../components/ui/useToast';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';

interface Draft {
  apiKey: string;
  apiSecret: string;
  accountRef: string;
}

const EMPTY_DRAFT: Draft = { apiKey: '', apiSecret: '', accountRef: '' };

/**
 * «بوابات الإعلان» in the tenant's own settings.
 *
 * One row per portal, each with the credential that portal actually asks for, a connect
 * action, the state, and when it last synced. The key is written by a database function
 * that checks the caller's role, and no screen can read it back: the table it lands in
 * has no grant for a signed-in browser at all. Every row here belongs to this tenant.
 */
export function PortalsPage({ tenantRole }: { tenantRole: string | null }) {
  const { notify } = useToast();
  const connectionsQuery = usePortalConnectionsQuery();
  const connectPortal = useConnectPortalMutation();
  const disconnectPortal = useDisconnectPortalMutation();

  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [rowError, setRowError] = useState<string | null>(null);

  const canManage = tenantRole === 'owner' || tenantRole === 'admin';

  const connections = useMemo(() => connectionsQuery.data ?? [], [connectionsQuery.data]);

  if (connectionsQuery.isLoading) return <LoadingState />;
  if (connectionsQuery.isError) {
    if (isPermissionError(connectionsQuery.error)) return <NoPermissionState />;
    return (
      <ErrorState
        message={mapErrorToArabic(connectionsQuery.error)}
        onRetry={() => void connectionsQuery.refetch()}
      />
    );
  }

  function draftFor(portal: PortalKey): Draft {
    return drafts[portal] ?? EMPTY_DRAFT;
  }

  function setDraft(portal: PortalKey, patch: Partial<Draft>) {
    setDrafts((current) => ({ ...current, [portal]: { ...draftFor(portal), ...patch } }));
  }

  async function handleConnect(portal: PortalKey) {
    setRowError(null);
    const draft = draftFor(portal);
    if (draft.apiKey.trim() === '') {
      setRowError(ar.portals.errorKeyRequired);
      return;
    }
    try {
      await connectPortal.mutateAsync({
        portal,
        apiKey: draft.apiKey.trim(),
        apiSecret: draft.apiSecret.trim() === '' ? null : draft.apiSecret.trim(),
        accountRef: draft.accountRef.trim() === '' ? null : draft.accountRef.trim(),
      });
      setDraft(portal, EMPTY_DRAFT);
      notify(ar.portals.toastConnected);
    } catch {
      setRowError(ar.portals.errorConnect);
    }
  }

  async function handleDisconnect(portal: PortalKey) {
    setRowError(null);
    try {
      await disconnectPortal.mutateAsync(portal);
      notify(ar.portals.toastDisconnected);
    } catch {
      setRowError(ar.portals.errorDisconnect);
    }
  }

  return (
    <section className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/settings"
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 shadow-2xs hover:bg-slate-50"
        >
          <ArrowBackIcon />
          <span>{ar.portals.backToSettings}</span>
        </Link>
      </div>

      <div>
        <h2 className="text-lg font-bold text-slate-900">{ar.portals.title}</h2>
        <p className="text-xs text-slate-500">{ar.portals.subtitle}</p>
      </div>

      {!canManage ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-800">
          {ar.portals.adminOnly}
        </p>
      ) : null}

      {rowError ? (
        <p className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
          {rowError}
        </p>
      ) : null}

      <ul className="space-y-3">
        {PORTAL_KEYS.map((portal) => {
          const requirement = PORTAL_REQUIREMENTS[portal];
          const connection = connections.find((row) => row.portal === portal) ?? null;
          const state = connection?.state ?? 'not_connected';
          const draft = draftFor(portal);
          const stateLabel =
            state === 'connected'
              ? ar.portals.states.connected
              : state === 'error'
                ? ar.portals.states.error
                : ar.portals.states.notConnected;

          return (
            <li key={portal} className="crm-card min-w-0 rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 space-y-0.5">
                  <p className="break-words text-sm font-bold text-slate-900">
                    {ar.portals.names[portal]}
                  </p>
                  <p className="break-words text-xs text-slate-500">
                    {ar.portals.authLines[requirement.auth]}
                  </p>
                </div>
                <span
                  className={`inline-flex items-center rounded-md border px-2 py-1 text-xs font-semibold ${
                    state === 'connected'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : state === 'error'
                        ? 'border-rose-200 bg-rose-50 text-rose-700'
                        : 'border-slate-200 bg-slate-50 text-slate-600'
                  }`}
                >
                  {stateLabel}
                </span>
              </div>

              <dl className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                <div className="min-w-0">
                  <dt className="text-slate-400">{ar.portals.accountLabel}</dt>
                  <dd className="break-words font-medium text-slate-800">
                    {connection?.account_ref ?? ar.portals.none}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-slate-400">{ar.portals.lastSyncLabel}</dt>
                  <dd className="font-medium text-slate-800">
                    {connection?.last_synced_at
                      ? formatCairoDateTime(connection.last_synced_at)
                      : ar.portals.never}
                  </dd>
                </div>
              </dl>

              {connection?.last_error ? (
                <p className="break-words rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs text-rose-700">
                  {connection.last_error}
                </p>
              ) : null}

              <p className="text-xs leading-relaxed text-slate-500">
                {fillTemplate(ar.portals.whereFrom, { source: requirement.source })}
              </p>

              {!requirement.selfServe ? (
                <p className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600">
                  {ar.portals.needsPartner}
                </p>
              ) : null}

              {canManage ? (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <Input
                    label={ar.portals.keyLabel}
                    name={`${portal}-key`}
                    dir="ltr"
                    autoComplete="off"
                    value={draft.apiKey}
                    onChange={(event) => setDraft(portal, { apiKey: event.target.value })}
                  />
                  <Input
                    label={ar.portals.secretLabel}
                    name={`${portal}-secret`}
                    dir="ltr"
                    type="password"
                    autoComplete="off"
                    value={draft.apiSecret}
                    onChange={(event) => setDraft(portal, { apiSecret: event.target.value })}
                  />
                  <Input
                    label={ar.portals.accountInputLabel}
                    name={`${portal}-account`}
                    value={draft.accountRef}
                    onChange={(event) => setDraft(portal, { accountRef: event.target.value })}
                  />
                </div>
              ) : null}

              <div className="flex flex-wrap items-center gap-2">
                {canManage ? (
                  <Button
                    size="sm"
                    disabled={connectPortal.isPending}
                    onClick={() => void handleConnect(portal)}
                  >
                    <CheckIcon />
                    {state === 'connected' ? ar.portals.reconnectButton : ar.portals.connectButton}
                  </Button>
                ) : null}
                {canManage && connection && state !== 'not_connected' ? (
                  <Button
                    variant="danger"
                    size="sm"
                    disabled={disconnectPortal.isPending}
                    onClick={() => void handleDisconnect(portal)}
                  >
                    <TrashIcon />
                    {ar.portals.disconnectButton}
                  </Button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>

      <p className="text-xs leading-relaxed text-slate-400">{ar.portals.secretNote}</p>
    </section>
  );
}
