import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { useAuth } from '../../features/auth/useAuth';
import { acceptInvite, previewInvite, type InvitePreview } from '../../features/team/invites';
import { buttonClass } from '../../components/ui/Button';
import { LoadingState } from '../../components/ui/StateView';

/** What a failed token means, in the words of the person holding it. */
function reasonFor(error: unknown): string {
  const text = String((error as { message?: string } | null)?.message ?? '');
  if (text === 'account_in_another_tenant') return ar.join.accountInAnotherCompany;
  if (text.includes('invite_email_mismatch')) return ar.join.emailMismatch;
  if (text.includes('invite_expired')) return ar.join.expired;
  if (text.includes('invite_used')) return ar.join.used;
  if (text.includes('invite_revoked')) return ar.join.revoked;
  if (text.includes('invite_not_found')) return ar.join.notFound;
  return ar.join.failed;
}

/**
 * A token the database cannot even read as a token is the same news as one nobody handed out:
 * there is no invitation behind this link. Any other refusal means the check did not happen, and
 * the page says so instead of calling a possibly-good link wrong.
 */
function isBadToken(error: unknown): boolean {
  const err = error as { code?: string; message?: string } | null;
  if (!err) return false;
  if (err.code === '22P02') return true;
  return String(err.message ?? '').includes('invalid input syntax');
}

/**
 * The other end of an invitation.
 *
 * Signed out, the page says which company is asking and which role, and offers the way in with
 * the address the invitation was sent to. Signed in, it joins the company and goes to the
 * dashboard. Nothing here needs an email to have been delivered: the owner sends the link.
 */
export function JoinPage() {
  const { token } = useParams<{ token: string }>();
  const { session, isLoading } = useAuth();
  const [preview, setPreview] = useState<InvitePreview | null>(null);
  // The link itself has a state: being checked, good, or one of the two ways it can be dead.
  // Without it a token nobody handed out left the page on «بنجهّز الدعوة...» for good.
  const [link, setLink] = useState<'checking' | 'ready' | 'invalid' | 'unreachable'>('checking');
  const [state, setState] = useState<'idle' | 'failed'>('idle');
  const [message, setMessage] = useState<string | null>(null);

  const next = `/join/${token ?? ''}`;

  useEffect(() => {
    if (!token) return;
    let alive = true;
    previewInvite(token)
      .then((row) => {
        if (!alive) return;
        setPreview(row);
        setLink(row ? 'ready' : 'invalid');
      })
      .catch((error) => {
        if (!alive) return;
        setPreview(null);
        setLink(isBadToken(error) ? 'invalid' : 'unreachable');
      });
    return () => {
      alive = false;
    };
  }, [token]);

  // The ref, not a state write, is what makes this one accept and only one: it is set
  // before the call, so a re-render cannot start a second one, and it survives the state
  // updates the call itself makes. The «بندخّلك» line is shown while the accept is in
  // flight, which is exactly while the state is still 'idle' with a session present.
  const accepted = useRef(false);

  useEffect(() => {
    if (!token || !session || accepted.current) return;
    accepted.current = true;
    acceptInvite(token)
      .then(() => {
        // A fresh load is the only way to be sure the shell reads the new company and role.
        window.location.assign('/overview');
      })
      .catch((error) => {
        setState('failed');
        setMessage(reasonFor(error));
      });
  }, [token, session]);

  if (isLoading || !token) return <LoadingState />;

  // A dead link stops here: no spinner, and no way in that could not work.
  const settled = link === 'invalid' || link === 'unreachable';

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#F6F8FB] p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
      <div className="crm-card w-full max-w-md space-y-4 rounded-xl p-6 text-center">
        <img src="/logo.png" alt="" className="mx-auto h-10 w-10 rounded-xl" />
        <h1 className="text-base font-bold text-slate-900">{ar.join.title}</h1>

        {link === 'invalid' ? (
          <p className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs font-medium text-rose-700">
            {ar.join.notFound}
          </p>
        ) : link === 'unreachable' ? (
          <p className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs font-medium text-rose-700">
            {ar.join.failed}
          </p>
        ) : preview ? (
          <p className="text-xs leading-relaxed text-slate-600">
            {ar.join.invitedTo
              .replace('{company}', preview.tenant_name)
              .replace('{role}', ar.team.roles[preview.role])
              .replace('{email}', preview.email_hint)}
          </p>
        ) : (
          <p className="text-xs text-slate-500">{ar.join.loadingInvite}</p>
        )}

        {message && !settled ? (
          <p className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs font-medium text-rose-700">
            {message}
          </p>
        ) : null}

        {settled ? (
          session ? (
            <Link
              to="/overview"
              className={buttonClass({ variant: 'secondary', className: 'w-full' })}
            >
              {ar.join.goToApp}
            </Link>
          ) : null
        ) : !session ? (
          <div className="space-y-2">
            <p className="text-[11px] leading-relaxed text-slate-500">{ar.join.signInFirst}</p>
            <Link
              to={`/login?next=${encodeURIComponent(next)}`}
              className={buttonClass({ className: 'w-full' })}
            >
              {ar.join.signInButton}
            </Link>
            <Link
              to={`/login?mode=signup&next=${encodeURIComponent(next)}`}
              className={buttonClass({ variant: 'secondary', className: 'w-full' })}
            >
              {ar.join.signUpButton}
            </Link>
          </div>
        ) : state === 'idle' ? (
          <p className="text-xs text-slate-500">{ar.join.joining}</p>
        ) : state === 'failed' ? (
          <Link
            to="/overview"
            className={buttonClass({ variant: 'secondary', className: 'w-full' })}
          >
            {ar.join.goToApp}
          </Link>
        ) : null}
      </div>
    </main>
  );
}
