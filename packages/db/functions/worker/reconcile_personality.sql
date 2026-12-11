-- core.personality is due for every firm whose writing waits and has no job (E: the hourly net). A person waits for
-- it on the step: one asked more than an hour ago with no job is failed as lost instead, and the step offers to ask
-- again.
create or replace function worker.reconcile_personality() returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v int;
begin
  update core.personality_writings w set status = 'failed', code = 'lost', finished_at = now()
  where w.status = 'waiting' and w.asked_at < now() - interval '1 hour'
    and not exists (select 1 from ops.jobs j where j.kind = 'core.personality' and j.key = w.org_id::text);
  select count(private.enqueue('core.personality', w.org_id::text, w.org_id))::int into v
  from core.personality_writings w
  where w.status = 'waiting'
    and not exists (select 1 from ops.jobs j where j.kind = 'core.personality' and j.key = w.org_id::text);
  return v;
end
$$;
