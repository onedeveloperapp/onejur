-- work.task_from_conversation is due for every proposal still waiting that has no job (E: the hourly net). A person
-- waits for it: one asked more than ten minutes ago is closed as lost instead, and the person asks again.
create or replace function worker.reconcile_task_from_conversation() returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v int;
begin
  update work.task_proposals x set status = 'failed', code = 'lost', finished_at = now()
  where x.status = 'waiting' and x.asked_at < now() - interval '10 minutes'
    and not exists (select 1 from ops.jobs j where j.kind = 'work.task_from_conversation' and j.key = x.id::text);
  select count(private.enqueue('work.task_from_conversation', x.id::text, x.org_id, '{}'::jsonb))::int into v
  from work.task_proposals x
  where x.status = 'waiting'
    and not exists (select 1 from ops.jobs j where j.kind = 'work.task_from_conversation' and j.key = x.id::text);
  return v;
end
$$;
