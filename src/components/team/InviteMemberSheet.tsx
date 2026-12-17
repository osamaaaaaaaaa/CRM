import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { ar } from '../../i18n/ar';
import { INVITE_ROLE_OPTIONS } from '../../lib/options';
import { zodResolver } from '../../lib/zodResolver';
import { createInvite, inviteLink, listInvites, revokeInvite } from '../../features/team/invites';
import type { MemberRole } from '../../features/team/types';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { useToast } from '../../components/ui/useToast';

const schema = z.object({
  fullName: z.string().trim().min(1, ar.validation.required).max(60),
  email: z.string().trim().email(ar.validation.invalidEmail),
  role: z.enum(['admin', 'sales', 'support', 'viewer']),
});

type InviteValues = z.infer<typeof schema>;

interface Pending {
  id: string;
  email: string;
  full_name: string | null;
  role: MemberRole;
  token: string;
}

/**
 * Inviting a colleague who has no account yet.
 *
 * The owner writes a name, an address and a role, and gets a link. The person opens it, makes an
 * account with that address, and lands inside the company with that role. The link is the whole
 * secret, so it is shown again under the form until it is used or revoked: an owner who closed
 * the sheet must not have to invent a second invitation to find the first one.
 */
export function InviteMemberSheet({ onDone }: { onDone: () => void }) {
  const { notify } = useToast();
  const [serverError, setServerError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ name: string; link: string } | null>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const [busy, setBusy] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<InviteValues>({
    resolver: zodResolver(schema),
    defaultValues: { fullName: '', email: '', role: 'sales' },
  });

  async function loadPending() {
    try {
      setPending(await listInvites());
    } catch {
      // A company that has never invited anyone has nothing to list; a read error is not
      // worth a red banner over a form that still works.
      setPending([]);
    }
  }

  useEffect(() => {
    void loadPending();
  }, []);

  async function onSubmit(values: InviteValues) {
    setServerError(null);
    try {
      const invite = await createInvite({
        email: values.email,
        fullName: values.fullName,
        role: values.role,
      });
      setCreated({ name: values.fullName.trim(), link: inviteLink(invite.token) });
      notify(ar.team.invite.created);
      reset({ fullName: '', email: '', role: 'sales' });
      await loadPending();
    } catch (error) {
      // The database message here is never something an owner can act on, so the sheet says
      // the one thing he can do instead of repeating it.
      void error;
      setServerError(ar.team.invite.failed);
    }
  }

  async function copy(link: string) {
    try {
      await navigator.clipboard.writeText(link);
      notify(ar.team.invite.copied);
    } catch {
      notify(ar.team.invite.copyFailed);
    }
  }

  async function revoke(id: string) {
    setBusy(true);
    try {
      await revokeInvite(id);
      notify(ar.team.invite.revoked);
      await loadPending();
    } catch {
      setServerError(ar.team.invite.failed);
    } finally {
      setBusy(false);
    }
  }

  const selectedRole = watch('role');

  return (
    <div className="space-y-5">
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <Input
          label={ar.team.nameLabel}
          error={errors.fullName?.message}
          {...register('fullName')}
        />
        <Input
          label={ar.team.emailLabel}
          type="email"
          dir="ltr"
          error={errors.email?.message}
          {...register('email')}
        />
        <div className="space-y-1.5">
          <SearchableSelect
            label={ar.team.roleLabel}
            value={selectedRole}
            onChange={(next) => {
              if (next === 'admin' || next === 'sales' || next === 'support' || next === 'viewer') {
                setValue('role', next);
              }
            }}
            options={INVITE_ROLE_OPTIONS}
          />
          <p className="text-[11px] leading-relaxed text-slate-500">
            {ar.team.roleDescriptions[selectedRole]}
          </p>
        </div>

        {serverError ? <p className="text-xs font-medium text-rose-600">{serverError}</p> : null}

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
          <Button variant="secondary" size="sm" type="button" onClick={onDone}>
            {ar.team.cancelButton}
          </Button>
          <Button size="sm" type="submit" disabled={isSubmitting}>
            {isSubmitting ? ar.team.invite.creating : ar.team.invite.createButton}
          </Button>
        </div>
      </form>

      {created ? (
        <div className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50/70 p-3">
          <p className="text-xs font-semibold text-emerald-800">
            {ar.team.invite.readyTitle.replace('{name}', created.name)}
          </p>
          <p className="text-[11px] leading-relaxed text-emerald-700">{ar.team.invite.readyBody}</p>
          <div className="flex flex-wrap items-center gap-2">
            <code
              dir="ltr"
              className="min-w-0 flex-1 truncate rounded border border-emerald-200 bg-white px-2 py-1.5 text-[11px] text-slate-700"
            >
              {created.link}
            </code>
            <Button size="sm" onClick={() => void copy(created.link)}>
              {ar.team.invite.copy}
            </Button>
          </div>
        </div>
      ) : null}

      <div className="space-y-2">
        <p className="text-xs font-semibold text-slate-700">{ar.team.invite.pendingTitle}</p>
        {pending.length === 0 ? (
          <p className="text-[11px] text-slate-400">{ar.team.invite.pendingEmpty}</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {pending.map((invite) => (
              <li
                key={invite.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-slate-800">
                    {invite.full_name || invite.email}
                  </p>
                  <p className="truncate text-[11px] text-slate-500" dir="ltr">
                    {invite.email}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void copy(inviteLink(invite.token))}
                  >
                    {ar.team.invite.copy}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busy}
                    onClick={() => void revoke(invite.id)}
                  >
                    {ar.team.invite.revoke}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
