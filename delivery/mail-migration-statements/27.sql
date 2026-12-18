create index mail_record_messages_history on public.mail_record_messages(tenant_id, user_id, record_kind, record_id, address, message_at desc, id desc);
