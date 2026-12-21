import { useState } from 'react';
import { t } from '../../i18n';
import { mapErrorToArabic } from '../../lib/errors';
import { formatCairoDate } from '../../lib/format';
import {
  useCreateReportLinkMutation,
  useReportLinksQuery,
  useRevokeReportLinkMutation,
} from '../../features/reportLinks/links';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Input } from '../ui/Input';
import { Sheet } from '../ui/Sheet';
import { useToast } from '../ui/useToast';
import { CopyIcon, TrashIcon } from '../ui/Icons';

/**
 * «لينك تقرير المطور»: the owner issues a read-only link for one project and one period.
 * The token is shown once, with the full address, because only its hash is stored.
 */
export function ReportLinkSheet({
  projectId,
  open,
  onClose,
}: {
  projectId: string;
  open: boolean;
  onClose: () => void;
}) {
  const { notify } = useToast();
  const linksQuery = useReportLinksQuery(open ? projectId : undefined);
  const createLink = useCreateReportLinkMutation(projectId);
  const revokeLink = useRevokeReportLinkMutation(projectId);
  const [periodDays, setPeriodDays] = useState('30');
  const [validDays, setValidDays] = useState('14');
  const [label, setLabel] = useState('');
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<string | null>(null);

  const url = token ? `${window.location.origin}/r/${token}` : '';

  async function submit() {
    setError(null);
    try {
      const created = await createLink.mutateAsync({
        periodDays: Number(periodDays) || 30,
        validDays: Number(validDays) || 14,
        label,
      });
      setToken(created);
      setLabel('');
      notify(t.reportLink.created);
    } catch (caught) {
      setError(mapErrorToArabic(caught, 'save'));
    }
  }

  async function revoke(id: string) {
    setError(null);
    try {
      await revokeLink.mutateAsync(id);
      notify(t.reportLink.revokedToast);
    } catch (caught) {
      setError(mapErrorToArabic(caught, 'save'));
    } finally {
      setRevokeTarget(null);
    }
  }

  async function copy() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      notify(t.reportLink.copied);
    } catch {
      // A browser that refuses the clipboard still shows the address to copy by hand.
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t.reportLink.title}
      subtitle={t.reportLink.body}
      size="lg"
      footer={
        <Button variant="secondary" onClick={onClose}>
          {t.common.close}
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Input
            label={t.reportLink.periodLabel}
            type="number"
            min={1}
            max={365}
            value={periodDays}
            suffix={t.reportLink.daysSuffix}
            onChange={(event) => setPeriodDays(event.target.value)}
          />
          <Input
            label={t.reportLink.validLabel}
            type="number"
            min={1}
            max={365}
            value={validDays}
            suffix={t.reportLink.daysSuffix}
            onChange={(event) => setValidDays(event.target.value)}
          />
        </div>
        <Input
          label={t.reportLink.labelLabel}
          value={label}
          onChange={(event) => setLabel(event.target.value)}
        />
        <Button onClick={() => void submit()} disabled={createLink.isPending}>
          {t.reportLink.create}
        </Button>
        {error ? <p className="text-xs font-medium text-rose-600">{error}</p> : null}

        {url ? (
          <div className="space-y-1.5 rounded-lg border border-emerald-200 bg-emerald-50/60 p-3">
            <p className="text-xs font-semibold text-emerald-900">{t.reportLink.created}</p>
            <p className="break-all text-[11px] text-emerald-800" dir="ltr">
              {url}
            </p>
            <Button variant="secondary" size="sm" onClick={() => void copy()}>
              <CopyIcon />
              {t.reportLink.copy}
            </Button>
          </div>
        ) : null}

        <div className="space-y-2 border-t border-slate-100 pt-3">
          <p className="text-xs font-semibold text-slate-800">{t.reportLink.existing}</p>
          {(linksQuery.data ?? []).length === 0 ? (
            <p className="text-[11px] text-slate-400">{t.reportLink.empty}</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {(linksQuery.data ?? []).map((link) => (
                <li
                  key={link.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-800">
                      {link.label ?? t.reportLink.title}
                    </p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      {t.reportLink.expires}: {formatCairoDate(link.expires_at)}
                      {link.revoked_at ? ` · ${t.reportLink.revoked}` : ''}
                    </p>
                  </div>
                  {!link.revoked_at ? (
                    <button
                      type="button"
                      aria-label={t.reportLink.revoke}
                      onClick={() => setRevokeTarget(link.id)}
                      disabled={revokeLink.isPending}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <TrashIcon />
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={revokeTarget !== null}
        title={t.reportLink.revokeTitle}
        message={t.reportLink.revokeBody}
        confirmLabel={t.reportLink.revoke}
        isPending={revokeLink.isPending}
        onConfirm={() => {
          if (revokeTarget) void revoke(revokeTarget);
        }}
        onCancel={() => setRevokeTarget(null)}
      />
    </Sheet>
  );
}
