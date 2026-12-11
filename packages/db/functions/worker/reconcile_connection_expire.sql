-- core.connection_expire is due for every live connection past its validity with no job for it (I: at every tick).
create or replace function worker.reconcile_connection_expire() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('core.connection_expire', c.id::text, c.org_id, '{}'::jsonb, c.expires_at))::int
  from core.connections c
  where c.status in ('connected', 'error') and c.expires_at is not null and c.expires_at <= now()
    and not exists (select 1 from ops.jobs j where j.kind = 'core.connection_expire' and j.key = c.id::text)
$$;
