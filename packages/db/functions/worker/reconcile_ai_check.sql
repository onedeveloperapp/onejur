-- ai.check is due for every check still waiting that has no job (E: the hourly net), asked in the last day: an older
-- one is closed as lost instead, so a check is never run a day after the operator asked for it.
create or replace function worker.reconcile_ai_check() returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v int;
begin
  update ai.checks c set status = 'failed', code = 'lost', finished_at = now()
  where c.status = 'waiting' and c.requested_at < now() - interval '1 day'
    and not exists (select 1 from ops.jobs j where j.kind = 'ai.check' and j.key = c.id::text);
  select count(private.enqueue('ai.check', c.id::text, null, '{}'::jsonb))::int into v
  from ai.checks c
  where c.status = 'waiting'
    and not exists (select 1 from ops.jobs j where j.kind = 'ai.check' and j.key = c.id::text);
  return v;
end
$$;
