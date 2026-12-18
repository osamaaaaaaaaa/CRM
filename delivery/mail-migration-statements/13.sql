create index mail_address_lookup on public.email_accounts(provider, lower(address)) where status='connected';
