-- Whoever leaves the firm takes their calendar link and the e-mail's stop links with them (parity TR-045): they stop
-- answering at once, and a return to the same firm later never brings them back. Skipped when the firm or the
-- person's account is going: their links go with it.
create or replace function private.agenda_member_left() returns trigger
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if not exists (select 1 from core.firms f where f.id = old.org_id)
     or not exists (select 1 from core.profiles p where p.id = old.user_id) then
    return old;
  end if;
  update core.access_links set revoked_at = now()
  where org_id = old.org_id and purpose in ('agenda_ics', 'morning_email_stop') and subject_type = 'person'
    and subject_id = old.user_id::text and revoked_at is null;
  return old;
end
$$;
