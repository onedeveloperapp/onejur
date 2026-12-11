-- The person sets a notice of OneJur aside (parity OP-027): once, for good, for them alone. One that no longer exists
-- answers the same.
create or replace function api.dismiss_announcement(p_announcement uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if auth.uid() is null or private.firm() is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  insert into msg.announcement_dismissals (announcement_id, user_id)
  select a.id, auth.uid() from msg.announcements a where a.id = p_announcement
  on conflict do nothing;
end
$$;
