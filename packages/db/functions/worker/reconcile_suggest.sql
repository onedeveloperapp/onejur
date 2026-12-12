-- msg.suggest is due for every suggestion still waiting that has no job (E: the hourly net). A person waits for it:
-- one asked more than ten minutes ago is closed as lost instead, and the person asks again.
create or replace function worker.reconcile_suggest() returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v int;
begin
  update msg.suggestions s set status = 'failed', code = 'lost', finished_at = now()
  where s.status = 'waiting' and s.asked_at < now() - interval '10 minutes'
    and not exists (select 1 from ops.jobs j where j.kind = 'msg.suggest' and j.key = s.id::text);
  select count(private.enqueue('msg.suggest', s.id::text, s.org_id, '{}'::jsonb))::int into v
  from msg.suggestions s
  where s.status = 'waiting'
    and not exists (select 1 from ops.jobs j where j.kind = 'msg.suggest' and j.key = s.id::text);
  return v;
end
$$;
