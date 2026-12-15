import { useEffect, useMemo, useRef, useState } from 'react';
import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import { formatCairoDateTime } from '../../lib/format';
import { useCreateActivityMutation } from '../../features/activities/mutations';
import { cleanAddress } from '../../features/mail/address';
import {
  MailError,
  disconnectMailbox,
  fetchMailConnectUrl,
  sendMailMessage,
} from '../../features/mail/client';
import {
  buildEmailActivity,
  buildMailClientActivity,
  buildMailtoUrl,
  type LoggedMail,
} from '../../features/mail/log';
import {
  useMailAccountQuery,
  useMailStatusQuery,
  useMailThreadQuery,
} from '../../features/mail/queries';
import type { MailMessage, MailTarget } from '../../features/mail/types';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { MailIcon } from '../ui/Icons';
import { Input, Textarea } from '../ui/Input';
import { useToast } from '../ui/useToast';

const MAIL_PARAM = 'mail';

/** The `?mail=` the function puts on the URL when Google comes back. */
function readRedirectResult(): string | null {
  if (typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search).get(MAIL_PARAM);
}

/** Drops `?mail=` from the address bar so a reload does not repeat the toast. */
function clearRedirectResult(): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  if (!url.searchParams.has(MAIL_PARAM)) return;
  url.searchParams.delete(MAIL_PARAM);
  window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
}

function redirectMessage(result: string): string {
  switch (result) {
    case 'connected':
      return ar.mail.results.connected;
    case 'denied':
      return ar.mail.results.denied;
    case 'state':
      return ar.mail.results.state;
    case 'no_address':
      return ar.mail.results.no_address;
    default:
      return ar.mail.results.error;
  }
}

function mailErrorText(error: unknown): string {
  if (error instanceof MailError) {
    if (error.code === 'needs_reconnect') return ar.mail.errors.needs_reconnect;
    if (error.code === 'not_connected') return ar.mail.errors.not_connected;
    if (error.code === 'not_configured') return ar.mail.errors.not_configured;
    if (error.code === 'not_deployed') return ar.mail.errors.not_deployed;
    if (error.code === 'unauthorized') return ar.mail.errors.unauthorized;
    if (error.code === 'timeout') return ar.mail.errors.timeout;
    if (error.code === 'network') return ar.mail.errors.network;
  }
  return ar.mail.errors.generic;
}

function replySubject(message: MailMessage): string {
  const subject = message.subject.trim();
  return subject === '' ? '' : `Re: ${subject}`;
}

/**
 * Email on a lead, a contact or a company: the Gmail thread with that address,
 * a reply box, and a `mailto:` fallback that works before the mailbox is
 * connected. Every send is logged as an `email` activity on the record.
 */
export function MailLauncher({ target }: { target: MailTarget }) {
  const { notify } = useToast();
  const accountQuery = useMailAccountQuery();
  const [redirect] = useState(readRedirectResult);
  const handled = useRef(false);
  const [open, setOpen] = useState(redirect !== null);
  const refetchAccount = accountQuery.refetch;

  useEffect(() => {
    if (handled.current || redirect === null) return;
    handled.current = true;
    clearRedirectResult();
    notify(redirectMessage(redirect));
    if (redirect === 'connected') void refetchAccount();
  }, [redirect, notify, refetchAccount]);

  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen((prev) => !prev)}>
        <MailIcon />
        {ar.mail.action}
      </Button>
      {open ? <MailPanel target={target} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function MailPanel({ target, onClose }: { target: MailTarget; onClose: () => void }) {
  const { notify } = useToast();
  const statusQuery = useMailStatusQuery();
  const accountQuery = useMailAccountQuery();
  const createActivity = useCreateActivityMutation();

  const [typedAddress, setTypedAddress] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [disconnectOpen, setDisconnectOpen] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [replyTo, setReplyTo] = useState<MailMessage | null>(null);
  const [sending, setSending] = useState(false);
  const [panelError, setPanelError] = useState<string | null>(null);
  const [mailtoMail, setMailtoMail] = useState<LoggedMail | null>(null);

  const account = accountQuery.data ?? null;
  const connected = account !== null;
  const address = useMemo(
    () => cleanAddress(target.address) ?? cleanAddress(typedAddress),
    [target.address, typedAddress]
  );
  const threadQuery = useMailThreadQuery(address, connected);
  const thread = threadQuery.data?.messages ?? [];
  const lastMessage = thread.length > 0 ? thread[thread.length - 1] : null;

  async function connect() {
    setConnecting(true);
    setPanelError(null);
    try {
      const url = await fetchMailConnectUrl(target.returnPath);
      window.location.assign(url);
    } catch (error) {
      setPanelError(mailErrorText(error));
      setConnecting(false);
    }
  }

  async function disconnect() {
    setDisconnecting(true);
    setPanelError(null);
    try {
      await disconnectMailbox();
      notify(ar.mail.disconnected);
      setDisconnectOpen(false);
      await accountQuery.refetch();
      await statusQuery.refetch();
    } catch (error) {
      setPanelError(mailErrorText(error));
    } finally {
      setDisconnecting(false);
    }
  }

  function startReply(message: MailMessage) {
    setReplyTo(message);
    setSubject(replySubject(message));
    setBody('');
    setPanelError(null);
    setMailtoMail(null);
  }

  function resetComposer() {
    setReplyTo(null);
    setSubject('');
    setBody('');
  }

  async function send() {
    if (!address) return;
    if (subject.trim() === '') {
      setPanelError(ar.mail.subjectRequired);
      return;
    }
    if (body.trim() === '') {
      setPanelError(ar.mail.bodyRequired);
      return;
    }
    setSending(true);
    setPanelError(null);
    const mail: LoggedMail = { to: address, subject, body };
    try {
      await sendMailMessage({
        to: address,
        subject,
        body,
        threadId: replyTo?.threadId ?? null,
        inReplyTo: replyTo?.messageId ?? null,
        references: replyTo?.messageId ?? null,
      });
      createActivity.mutate(buildEmailActivity(target, mail), {
        onSuccess: () => notify(ar.mail.sentToast),
        onError: () => notify(ar.mail.logFailed),
      });
      resetComposer();
      setMailtoMail(null);
      await threadQuery.refetch();
    } catch (error) {
      setPanelError(mailErrorText(error));
    } finally {
      setSending(false);
    }
  }

  function openInMailClient() {
    if (!address) return;
    if (subject.trim() === '') {
      setPanelError(ar.mail.subjectRequired);
      return;
    }
    const mail: LoggedMail = { to: address, subject, body };
    window.location.href = buildMailtoUrl(mail);
    setMailtoMail(mail);
    setPanelError(null);
  }

  function logMailClientSend() {
    if (!mailtoMail) return;
    createActivity.mutate(buildMailClientActivity(target, mailtoMail), {
      onSuccess: () => {
        notify(ar.mail.loggedToast);
        setMailtoMail(null);
        resetComposer();
      },
      onError: () => notify(ar.mail.logFailed),
    });
  }

  const statusLoading = statusQuery.isLoading || accountQuery.isLoading;

  return (
    <div className="crm-card animate-popover-in basis-full space-y-4 rounded-xl border-blue-200 bg-blue-50/30 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-blue-700">
            <MailIcon />
            {ar.mail.panelTitle}
          </h3>
          <p className="mt-0.5 text-[11px] text-slate-500">{ar.mail.panelHint}</p>
        </div>
        <div className="flex items-center gap-2">
          {connected ? (
            <Button variant="ghost" size="sm" onClick={() => setDisconnectOpen(true)}>
              {ar.mail.disconnect}
            </Button>
          ) : null}
          <Button variant="ghost" size="sm" onClick={onClose}>
            {ar.mail.close}
          </Button>
        </div>
      </div>

      {statusLoading ? <p className="text-xs text-slate-500">{ar.mail.loading}</p> : null}

      {!statusLoading && connected && account ? (
        <p className="text-[11px] font-medium text-emerald-700">
          {fillTemplate(ar.mail.connectedAs, { address: account.address })}
        </p>
      ) : null}

      {panelError ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs font-medium text-rose-700">
          {panelError}
        </div>
      ) : null}

      {!statusLoading && !connected ? (
        <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-3">
          <p className="text-xs font-semibold text-slate-800">{ar.mail.notConnectedTitle}</p>
          <p className="text-[11px] leading-relaxed text-slate-600">{ar.mail.notConnectedBody}</p>
          <div className="space-y-1 rounded-md bg-slate-50 p-2.5">
            <p className="text-[11px] font-semibold text-slate-700">{ar.mail.scopesTitle}</p>
            <p className="text-[11px] text-slate-600">• {ar.mail.scopeRead}</p>
            <p className="text-[11px] text-slate-600">• {ar.mail.scopeSend}</p>
            <p className="text-[11px] text-slate-500">{ar.mail.scopeNote}</p>
          </div>
          {statusQuery.data?.configured === false ? (
            <p className="text-[11px] font-medium text-amber-700">{ar.mail.setupNeeded}</p>
          ) : (
            <Button size="sm" disabled={connecting} onClick={() => void connect()}>
              {connecting ? ar.mail.connecting : ar.mail.connect}
            </Button>
          )}
        </div>
      ) : null}

      {connected && !address ? (
        <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
          {target.addressEditable ? (
            <Input
              label={ar.mail.addressLabel}
              placeholder={ar.mail.addressPlaceholder}
              dir="ltr"
              value={typedAddress}
              onChange={(event) => setTypedAddress(event.target.value)}
            />
          ) : null}
          <p className="text-[11px] text-slate-500">
            {target.addressEditable && typedAddress.trim() === ''
              ? ar.mail.addressPlaceholderHint
              : target.addressEditable
                ? ar.mail.addressInvalid
                : ar.mail.addressMissing}
          </p>
        </div>
      ) : null}

      {connected && address ? (
        <div className="space-y-3">
          <div className="rounded-lg border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2">
              <p className="text-xs font-semibold text-slate-800">
                {fillTemplate(ar.mail.threadTitle, { address })}
              </p>
              {threadQuery.isFetching ? (
                <span className="text-[11px] text-slate-400">{ar.mail.threadLoading}</span>
              ) : null}
            </div>

            {threadQuery.isError ? (
              <div className="space-y-2 p-3">
                <p className="text-[11px] text-rose-700">{ar.mail.threadFailed}</p>
                <Button variant="secondary" size="sm" onClick={() => void threadQuery.refetch()}>
                  {ar.mail.threadRetry}
                </Button>
              </div>
            ) : thread.length === 0 && !threadQuery.isLoading ? (
              <p className="p-3 text-[11px] text-slate-500">{ar.mail.threadEmpty}</p>
            ) : (
              <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
                {thread.map((message) => (
                  <div key={message.id} className="space-y-1 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                      <span className="font-semibold text-slate-700" dir="ltr">
                        {message.from}
                      </span>
                      <span>{formatCairoDateTime(message.date)}</span>
                    </div>
                    <p className="text-xs font-semibold text-slate-800">
                      {message.subject === '' ? ar.mail.activityFallbackSubject : message.subject}
                    </p>
                    <p className="whitespace-pre-wrap text-[11px] leading-relaxed text-slate-600">
                      {message.body}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-800">
                {replyTo ? ar.mail.replyTitle : ar.mail.composeTitle}
              </p>
              {lastMessage && !replyTo ? (
                <Button variant="ghost" size="sm" onClick={() => startReply(lastMessage)}>
                  {ar.mail.replyAction}
                </Button>
              ) : null}
              {replyTo ? (
                <Button variant="ghost" size="sm" onClick={resetComposer}>
                  {ar.mail.replyCancel}
                </Button>
              ) : null}
            </div>
            {replyTo ? <p className="text-[11px] text-slate-500">{ar.mail.replyHint}</p> : null}
            <Input
              label={ar.mail.subjectLabel}
              value={subject}
              onChange={(event) => setSubject(event.target.value)}
            />
            <Textarea
              label={ar.mail.bodyLabel}
              rows={5}
              value={body}
              onChange={(event) => setBody(event.target.value)}
            />
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" disabled={sending} onClick={() => void send()}>
                {sending ? ar.mail.sending : ar.mail.send}
              </Button>
              <Button variant="secondary" size="sm" onClick={openInMailClient}>
                {ar.mail.openInMailClient}
              </Button>
            </div>
            {mailtoMail ? (
              <div className="space-y-1.5 rounded-md bg-slate-50 p-2.5">
                <p className="text-[11px] text-slate-600">{ar.mail.mailClientBody}</p>
                <Button variant="secondary" size="sm" onClick={logMailClientSend}>
                  {ar.mail.logSent}
                </Button>
              </div>
            ) : (
              <p className="text-[11px] text-slate-500">{ar.mail.mailClientTitle}</p>
            )}
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={disconnectOpen}
        title={ar.mail.disconnect}
        message={ar.mail.disconnectConfirm}
        isPending={disconnecting}
        onConfirm={() => void disconnect()}
        onCancel={() => setDisconnectOpen(false)}
      />
    </div>
  );
}
