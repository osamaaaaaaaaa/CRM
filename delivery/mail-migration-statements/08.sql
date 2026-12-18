create policy no_mail_activity_audit on public.activity_log as restrictive for select to authenticated using (table_name <> 'activities' or private.audit_activity_is_not_mail(tenant_id, record_id));
