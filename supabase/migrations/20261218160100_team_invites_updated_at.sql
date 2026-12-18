alter table public.team_invites add column if not exists updated_at timestamptz;
update public.team_invites set updated_at = created_at where updated_at is null;
alter table public.team_invites alter column updated_at set default now();
alter table public.team_invites alter column updated_at set not null;
