-- The one click that stops a person's weekly summary (parity TR-080): from the e-mail's own link or the mail program's
-- "cancelar inscrição" (RFC 8058), asked by the server's own role with the token. Stops that summary and nothing else;
-- on the record. 'stopped', 'already', or null for a link that does not open.
create or replace function api.weekly_digest_stop(p_token text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  a record;
  v_user uuid;
begin
  select * into a from private.access_link_resolve(p_token) r
  where r.purpose = 'weekly_digest_stop' and r.subject_type = 'person';
  if not found then
    return null;
  end if;
  v_user := a.subject_id::uuid;
  if exists (select 1 from core.person_settings s where s.user_id = v_user and not s.weekly_digest) then
    return 'already';
  end if;
  insert into core.person_settings (user_id, weekly_digest) values (v_user, false)
  on conflict (user_id) do update set weekly_digest = false, updated_at = now();
  perform private.record_audit('core.weekly_digest_stopped', a.org_id, 'person', v_user::text);
  return 'stopped';
end
$$;
