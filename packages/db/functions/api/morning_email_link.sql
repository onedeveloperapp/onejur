-- The page of the e-mail's "parar" link (parity TR-044), asked by the server's own role: whether the link opens and
-- whether the person's e-mail of the morning is already stopped. Null for a link that does not open.
create or replace function api.morning_email_link(p_token text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  a record;
begin
  select * into a from private.access_link_resolve(p_token) r
  where r.purpose = 'morning_email_stop' and r.subject_type = 'person';
  if not found then
    return null;
  end if;
  return jsonb_build_object('stopped', coalesce((select s.morning_email = false from core.person_settings s
                                                 where s.user_id = a.subject_id::uuid), false));
end
$$;
