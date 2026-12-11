-- core.area_script is due for every area whose writing waits and has no job (E: the hourly net). A person waits for
-- it on the step: one asked more than an hour ago with no job is failed as lost instead, and the step offers to ask
-- again. A writing owed an area that left the firm's own is dropped.
create or replace function worker.reconcile_area_scripts() returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v int;
begin
  -- A writing owed an area that is no longer the firm's own (taken out, or now a module's) is owed no longer.
  delete from core.area_script_writings w
  where not private.own_area(w.org_id, w.area_id);
  update core.area_script_writings w set status = 'failed', code = 'lost', finished_at = now()
  where w.status = 'waiting' and w.asked_at < now() - interval '1 hour'
    and not exists (select 1 from ops.jobs j where j.kind = 'core.area_script' and j.key = w.area_id::text);
  select count(private.enqueue('core.area_script', w.area_id::text, w.org_id))::int into v
  from core.area_script_writings w
  where w.status = 'waiting'
    and not exists (select 1 from ops.jobs j where j.kind = 'core.area_script' and j.key = w.area_id::text);
  return v;
end
$$;
