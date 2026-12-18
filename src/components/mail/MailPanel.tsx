import { useId, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { formatCairoDateTime } from '../../lib/format';
import { useContactsPageQuery } from '../../features/contacts/queries';
import { cleanAddress } from '../../features/mail/address';
import { MailError, sendMailMessage } from '../../features/mail/client';
import { useMailStatusQuery, useMailThreadQuery } from '../../features/mail/queries';
import type { MailMessage, MailRecord, MailTarget } from '../../features/mail/types';
import { Button } from '../ui/Button';
import { MailIcon } from '../ui/Icons';
import { Input, Textarea } from '../ui/Input';
import { Sheet } from '../ui/Sheet';
import { useToast } from '../ui/useToast';

const copy = ar.mail.personal;

export function MailLauncher({ target }: { target: MailTarget }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        <MailIcon />
        {ar.mail.action}
      </Button>
      <Sheet
        open={open}
        size="lg"
        title={ar.mail.panelTitle}
        subtitle={target.recordName}
        onClose={() => setOpen(false)}
      >
        {open ? <MailRecordBody target={target} /> : null}
      </Sheet>
    </>
  );
}

function MailRecordBody({ target }: { target: MailTarget }) {
  const address = cleanAddress(target.address);
  if (target.leadId && address)
    return <Conversation record={{ kind: 'lead', recordId: target.leadId, address }} />;
  if (target.contactId && address)
    return <Conversation record={{ kind: 'contact', recordId: target.contactId, address }} />;
  if (!target.contactId && target.companyId)
    return <CompanyCorrespondence companyId={target.companyId} />;
  return <p className="py-5 text-sm text-slate-600">{ar.mail.addressMissing}</p>;
}

function CompanyCorrespondence({ companyId }: { companyId: string }) {
  const contactSearchId = useId();
  const [selected, setSelected] = useState<{ address: string; name: string } | null>(null);
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const query = useContactsPageQuery({
    companyId,
    search,
    page,
    pageSize: 15,
    sort: 'name',
    dir: 'asc',
    hasEmail: true,
  });
  if (selected)
    return (
      <div className="space-y-3 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <b className="text-sm">{selected.name}</b>
          <Button size="sm" variant="ghost" onClick={() => setSelected(null)}>
            {copy.changeContact}
          </Button>
        </div>
        <Conversation
          record={{ kind: 'company', recordId: companyId, address: selected.address }}
        />
      </div>
    );
  return (
    <div className="space-y-3 py-4">
      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          setSearch(typed.trim());
        }}
      >
        <div className="min-w-0 flex-1">
          <Input
            id={contactSearchId}
            label={copy.contactLabel}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
        </div>
        <Button type="submit" variant="secondary">
          {copy.search}
        </Button>
      </form>
      {query.isPending ? (
        <p role="status">{ar.mail.loading}</p>
      ) : query.isError ? (
        <Button type="button" variant="secondary" onClick={() => void query.refetch()}>
          {ar.mail.threadRetry}
        </Button>
      ) : query.data.rows.length === 0 ? (
        <p className="text-sm text-slate-600">{copy.noContacts}</p>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {query.data.rows.map((contact) => {
            const email = cleanAddress(contact.email);
            return email ? (
              <li key={contact.id}>
                <button
                  type="button"
                  className="w-full px-3 py-2 text-start text-sm hover:bg-slate-50"
                  onClick={() => setSelected({ address: email, name: contact.name })}
                >
                  {contact.name}
                </button>
              </li>
            ) : null;
          })}
        </ul>
      )}
      <div className="flex gap-2">
        {page > 1 ? (
          <Button size="sm" variant="secondary" onClick={() => setPage(page - 1)}>
            {copy.previous}
          </Button>
        ) : null}
        {(query.data?.total ?? 0) > page * 15 ? (
          <Button size="sm" variant="secondary" onClick={() => setPage(page + 1)}>
            {copy.next}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function Conversation({ record }: { record: MailRecord }) {
  const inputId = useId();
  const account = useMailStatusQuery();
  const thread = useMailThreadQuery(record);
  const { notify } = useToast();
  const [reply, setReply] = useState<MailMessage | null>(null);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [compose, setCompose] = useState(false);
  const [failure, setFailure] = useState('');
  const results = [
    ...new Map(
      (thread.data?.pages ?? []).flatMap((page) => page.messages).map((m) => [m.id, m])
    ).values(),
  ];

  function start(message: MailMessage | null) {
    setReply(message);
    setSubject(message?.subject ?? '');
    setBody('');
    setFailure('');
    setUncertain(false);
    setCompose(true);
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    if (sending || uncertain) return;
    if (!reply && !subject.trim()) {
      setFailure(ar.mail.subjectRequired);
      return;
    }
    if (!body.trim()) {
      setFailure(ar.mail.bodyRequired);
      return;
    }
    setSending(true);
    setFailure('');
    try {
      const sent = await sendMailMessage({ ...record, subject, body, replyId: reply?.id });
      setCompose(false);
      notify(sent.logged ? ar.mail.sentToast : copy.sentDelayed);
      await thread.refetch();
    } catch (e) {
      if (e instanceof MailError && ['send_uncertain', 'network', 'timeout'].includes(e.code)) {
        setUncertain(true);
        setFailure(copy.sentUncertain);
      } else if (e instanceof MailError && e.code === 'needs_reconnect')
        setFailure(ar.mail.errors.needs_reconnect);
      else setFailure(ar.mail.errors.generic);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-4 py-4">
      <div className="flex flex-wrap items-center gap-2">
        {account.data?.connected ? (
          <Button type="button" size="sm" onClick={() => start(null)} disabled={compose}>
            {ar.mail.composeTitle}
          </Button>
        ) : null}
        {!account.isPending && !account.data?.connected ? (
          <Link
            className="rounded-md border border-slate-200 px-3 py-1.5 text-sm font-medium text-blue-700"
            to="/settings/mail"
          >
            {copy.settingsLink}
          </Link>
        ) : null}
        <Button
          size="sm"
          variant="secondary"
          disabled={thread.isFetching}
          onClick={() => void thread.refetch()}
        >
          {copy.refresh}
        </Button>
      </div>
      <p className="text-xs text-slate-600">{copy.privacyShort}</p>
      {compose ? (
        <form
          onSubmit={(e) => void send(e)}
          className="space-y-3 rounded-lg border border-blue-100 bg-blue-50/30 p-3"
        >
          {reply ? (
            <p className="break-words text-sm font-semibold">
              {reply.subject || ar.mail.activityFallbackSubject}
            </p>
          ) : (
            <Input
              id={`${inputId}-subject`}
              label={ar.mail.subjectLabel}
              value={subject}
              maxLength={200}
              onChange={(e) => setSubject(e.target.value)}
            />
          )}
          <Textarea
            id={`${inputId}-body`}
            label={ar.mail.bodyLabel}
            rows={5}
            value={body}
            maxLength={20000}
            onChange={(e) => setBody(e.target.value)}
          />
          {failure ? (
            <p role="alert" className="text-sm text-rose-700">
              {failure}
            </p>
          ) : null}
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={sending || uncertain}>
              {sending ? ar.mail.sending : ar.mail.send}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={sending}
              onClick={() => setCompose(false)}
            >
              {ar.common.cancel}
            </Button>
          </div>
        </form>
      ) : null}
      {thread.isPending ? (
        <p role="status" className="text-sm text-slate-600">
          {ar.mail.threadLoading}
        </p>
      ) : null}
      {thread.isError ? (
        <p role="alert" className="text-sm text-rose-700">
          {ar.mail.threadFailed}
        </p>
      ) : null}
      {thread.data?.pages[0]?.delayed ? (
        <p role="status" className="text-sm text-slate-600">
          {copy.syncDelayed}
        </p>
      ) : null}
      {thread.isSuccess && !results.length ? (
        <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">{copy.empty}</p>
      ) : null}
      {results.length ? (
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {results.map((message) => (
            <li key={message.id} className="space-y-2 p-3">
              <details className="group">
                <summary className="cursor-pointer space-y-1 break-words text-sm font-semibold text-slate-900">
                  <span>{message.subject || ar.mail.activityFallbackSubject}</span>
                  <span className="ms-2 inline-flex rounded bg-slate-100 px-1.5 text-xs font-medium text-slate-700">
                    {message.direction === 'outbound' ? copy.outbound : copy.inbound}
                  </span>
                  <span className="block text-xs font-normal text-slate-600">
                    {formatCairoDateTime(message.date)}
                  </span>
                  {message.snippet ? (
                    <span
                      dir="auto"
                      className="block truncate text-xs font-normal text-slate-500 group-open:hidden"
                    >
                      {message.snippet}
                    </span>
                  ) : null}
                </summary>
                <p
                  dir="auto"
                  className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700"
                >
                  {message.body}
                </p>
              </details>
              {message.canReply && message.mailbox === account.data?.address ? (
                <Button size="sm" variant="ghost" onClick={() => start(message)} disabled={compose}>
                  {ar.mail.replyAction}
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {thread.hasNextPage ? (
        <Button
          size="sm"
          variant="secondary"
          disabled={thread.isFetching}
          onClick={() => void thread.fetchNextPage()}
        >
          {copy.older}
        </Button>
      ) : null}
    </div>
  );
}
