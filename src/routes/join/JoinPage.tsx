import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { useAuth } from '../../features/auth/useAuth';
import { acceptInvite, previewInvite, type InvitePreview } from '../../features/team/invites';
import { Button } from '../../components/ui/Button';
import { LoadingState } from '../../components/ui/StateView';

/** What a failed token means, in the words of the person holding it. */
function reasonFor(error: unknown): string {
  const text = String((error as { message?: string } | null)?.message ?? '');
  if (text.includes('invite_email_mismatch')) return ar.join.emailMismatch;
  if (text.includes('invite_expired')) return ar.join.expired;
  if (text.includes('invite_used')) return ar.join.used;
  if (text.includes('invite_revoked')) return ar.join.revoked;
  if (text.includes('invite_not_found')) return ar.join.notFound;
  return ar.join.failed;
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
  const [state, setState] = useState<'idle' | 'failed'>('idle');
  const [previewFailed, setPreviewFailed] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const next = `/join/${token ?? ''}`;

  useEffect(() => {
    if (!token) return;
    let alive = true;
    previewInvite(token)
      .then((row) => {
        if (alive) setPreview(row);
      })
      .catch(() => {
        if (!alive) return;
        setPreview(null);
        setPreviewFailed(true);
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

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F6F8FB] p-6">
      <div className="crm-card w-full max-w-md space-y-4 rounded-xl p-6 text-center">
        <img src="/logo.png" alt="" className="mx-auto h-10 w-10 rounded-xl" />
        <h1 className="text-base font-bold text-slate-900">{ar.join.title}</h1>

        {previewFailed ? (
          <p className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs font-medium text-rose-700">
            {ar.join.notFound}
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

        {message ? (
          <p className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs font-medium text-rose-700">
            {message}
          </p>
        ) : null}

        {!session ? (
          <div className="space-y-2">
            <p className="text-[11px] leading-relaxed text-slate-500">{ar.join.signInFirst}</p>
            <Link to={`/login?next=${encodeURIComponent(next)}`}>
              <Button className="w-full">{ar.join.signInButton}</Button>
            </Link>
            <Link to={`/login?mode=signup&next=${encodeURIComponent(next)}`}>
              <Button variant="secondary" className="w-full">
                {ar.join.signUpButton}
              </Button>
            </Link>
          </div>
        ) : state === 'idle' ? (
          <p className="text-xs text-slate-500">{ar.join.joining}</p>
        ) : state === 'failed' ? (
          <Link to="/overview">
            <Button variant="secondary" className="w-full">
              {ar.join.goToApp}
            </Button>
          </Link>
        ) : null}
      </div>
    </main>
  );
}
