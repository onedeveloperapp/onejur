-- A connection whose validity ended: its token is discarded and it shows as expired (parity ID-058). Called by the
-- read that meets it and by core.connection_expire at the kept instant, with the row already locked. Answers expired,
-- or nothing when it was not due.
create or replace function private.connection_expire(p_connection uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c core.connections;
begin
  select * into c from core.connections x where x.id = p_connection for update;
  if c.id is null or c.status not in ('connected', 'error') or c.expires_at is null or c.expires_at > now() then
    return 'nothing';
  end if;
  delete from custody.secrets s where s.connection_id = c.id;
  update core.connections x set status = 'expired' where x.id = c.id;
  perform private.record_audit('core.connection_expired', c.org_id, 'connection', c.id::text,
    jsonb_strip_nulls(jsonb_build_object('provider', c.provider, 'custody', c.custody)));
  return 'expired';
end
$$;
