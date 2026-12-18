create trigger email_activity_owner_immutable before update on public.activities for each row execute function private.guard_email_activity_boundary();
