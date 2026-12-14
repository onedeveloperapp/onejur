-- What a person's calendar link answers (parity TR-045), asked by the server's own role with the token of the address:
-- the person's deadlines, hearings and sessions from a month back to half a year ahead (the whole firm's, for who reads
-- it whole), while the link was not ended or replaced and the person is still of the firm. Null otherwise: the route
-- answers 404, and nothing says whether the link ever existed.
create or replace function api.agenda_feed(p_token text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  a record;
  v_user uuid;
  today date := private.brasilia_today();
begin
  select * into a from private.access_link_resolve(p_token) r
  where r.purpose = 'agenda_ics' and r.subject_type = 'person';
  if not found then
    return null;
  end if;
  v_user := a.subject_id::uuid;
  if not exists (select 1 from core.memberships m where m.org_id = a.org_id and m.user_id = v_user) then
    return null;
  end if;
  return private.agenda_items(a.org_id, today - 30, today + 180, false)
    || jsonb_build_object('user_id', v_user, 'whole_firm', private.agenda_whole_firm(a.org_id, v_user));
end
$$;
