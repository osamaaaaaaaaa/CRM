import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '../../components/ui/Button';
import { Sheet } from '../../components/ui/Sheet';
import { ErrorState, LoadingState } from '../../components/ui/StateView';
import { ar } from '../../i18n/ar';
import {
  MailError,
  disconnectMailbox,
  fetchMailConnectUrl,
  finishMailboxConnection,
} from '../../features/mail/client';
import { useMailStatusQuery } from '../../features/mail/queries';

const copy = ar.mail.personal;

export function PersonalMailPage() {
  const query = useMailStatusQuery();
  const cache = useQueryClient();
  const [returned] = useState(() => {
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    if (!fragment.has('mail_error') && !fragment.has('mail_code')) return null;
    return {
      code: fragment.get('mail_code'),
      state: fragment.get('mail_state'),
      denied: fragment.has('mail_error'),
    };
  });
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(Boolean(returned?.code && returned.state));
  const [notice, setNotice] = useState('');
  const [failure, setFailure] = useState(
    returned && (!returned.code || !returned.state)
      ? returned.denied
        ? ar.mail.results.denied
        : ar.mail.results.state
      : ''
  );
  const handled = useRef(false);

  useEffect(() => {
    if (!returned || handled.current) return;
    handled.current = true;
    const current = new URL(window.location.href);
    current.hash = '';
    window.history.replaceState(window.history.state, '', current);
    if (!returned.code || !returned.state) return;
    void finishMailboxConnection(returned.code, returned.state)
      .then(async () => {
        await cache.invalidateQueries({ queryKey: ['mail'] });
        setNotice(copy.connected);
      })
      .catch((error: unknown) => {
        if (error instanceof MailError && error.code === 'invalid_state')
          setFailure(ar.mail.results.state);
        else if (error instanceof MailError && error.code === 'consent_incomplete')
          setFailure(copy.needBoth);
        else setFailure(ar.mail.results.error);
      })
      .finally(() => setBusy(false));
  }, [cache, returned]);

  async function change() {
    setFailure('');
    setNotice('');
    setBusy(true);
    try {
      if (query.data?.connected) {
        const { providerRevoked } = await disconnectMailbox();
        setOpen(false);
        await cache.invalidateQueries({ queryKey: ['mail'] });
        setNotice(providerRevoked ? ar.mail.disconnected : copy.disconnectedLocally);
      } else {
        window.location.assign(await fetchMailConnectUrl());
      }
    } catch {
      setFailure(ar.mail.errors.generic);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto max-w-3xl space-y-4">
      <header className="space-y-1">
        <h2 className="text-lg font-bold text-slate-900">{copy.title}</h2>
        <p className="text-sm text-slate-600">{copy.privacy}</p>
      </header>
      {notice ? (
        <p role="status" className="text-sm text-emerald-700">
          {notice}
        </p>
      ) : null}
      {failure ? (
        <p role="alert" className="text-sm text-rose-700">
          {failure}
        </p>
      ) : null}
      {query.isPending ? (
        <LoadingState />
      ) : query.isError ? (
        <ErrorState message={ar.mail.errors.generic} onRetry={() => void query.refetch()} />
      ) : (
        <article className="crm-card flex flex-wrap items-center justify-between gap-3 rounded-xl p-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">{copy.provider}</h3>
            <p className="text-sm text-slate-600">
              {query.data.connected ? <bdi>{query.data.address}</bdi> : ar.mail.notConnectedTitle}
            </p>
            {!query.data.configured ? (
              <p className="text-sm text-slate-600">{copy.unavailable}</p>
            ) : null}
          </div>
          {query.data.configured || query.data.connected ? (
            <Button type="button" variant="secondary" disabled={busy} onClick={() => setOpen(true)}>
              {query.data.connected ? ar.mail.disconnect : ar.mail.connect}
            </Button>
          ) : null}
        </article>
      )}
      <Sheet
        open={open}
        title={query.data?.connected ? ar.mail.disconnect : ar.mail.connect}
        onClose={() => {
          if (!busy) setOpen(false);
        }}
        footer={
          <Button type="button" disabled={busy} onClick={() => void change()}>
            {busy ? ar.mail.loading : query.data?.connected ? ar.mail.disconnect : ar.mail.connect}
          </Button>
        }
      >
        <div className="space-y-3 py-4 text-sm text-slate-700">
          <p>{query.data?.connected ? copy.disconnectHint : copy.connectHint}</p>
          {failure ? (
            <p role="alert" className="text-rose-700">
              {failure}
            </p>
          ) : null}
        </div>
      </Sheet>
    </section>
  );
}
