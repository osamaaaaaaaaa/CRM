create policy only_own_record_messages on public.mail_record_messages for select to authenticated using (user_id = (select auth.uid()) and tenant_id = (select private.active_tenant_id()));
