alter table public.email_accounts add unique (tenant_id, user_id, provider);
