alter table public.email_credentials add column token_version uuid not null default gen_random_uuid();
