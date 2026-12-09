-- The person looked at the bell: what came before now is no longer new. A definer that writes only the caller's row.
create or replace function api.bell_seen() returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'no_session' using errcode = '42501';
  end if;
  insert into msg.bell_state (user_id, seen_until) values (auth.uid(), now())
  on conflict (user_id) do update set seen_until = excluded.seen_until;
end
$$;
