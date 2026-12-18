create trigger guard_mail_watch_write before insert on public.mail_record_watches for each row execute function private.guard_mail_record_write();
