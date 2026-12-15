-- The page of the summary's "parar" link (parity TR-080), asked by the server's own role: whether the link opens and
-- whether the person's weekly summary is already stopped. Null for a link that does not open.
create or replace function api.weekly_digest_link(p_token text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  a record;
begin
  select * into a from private.access_link_resolve(p_token) r
  where r.purpose = 'weekly_digest_stop' and r.subject_type = 'person';
  if not found then
    return null;
  end if;
  return jsonb_build_object('stopped', coalesce((select s.weekly_digest = false from core.person_settings s
                                                 where s.user_id = a.subject_id::uuid), false));
end
$$;
