create trigger guard_mail_message_write before insert or update on public.mail_record_messages for each row execute function private.guard_mail_record_write();
