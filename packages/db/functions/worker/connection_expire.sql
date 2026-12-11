-- A connection reached the validity its vendor gave (core.connection_expire, keyed by the connection): its token is
-- discarded. A validity moved later by a new seal is a new instant: early, it waits for it again. Answers what it did.
create or replace function worker.connection_expire(p_connection uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c core.connections;
begin
  select * into c from core.connections x where x.id = p_connection for update;
  if c.id is null or c.status not in ('connected', 'error') or c.expires_at is null then
    return 'nothing';
  end if;
  if c.expires_at > now() then
    perform private.enqueue('core.connection_expire', c.id::text, c.org_id, '{}'::jsonb, c.expires_at);
    return 'not_due';
  end if;
  return private.connection_expire(c.id);
end
$$;
