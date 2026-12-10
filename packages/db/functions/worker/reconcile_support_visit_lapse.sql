-- ops.support_visit_lapse is due for every open visit past its minutes with no job for it (I: one probe of
-- support_visits_due).
create or replace function worker.reconcile_support_visit_lapse() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('ops.support_visit_lapse', v.id::text, null, '{}'::jsonb, v.ends_at))::int
  from ops.support_visits v
  where v.ended_at is null and v.ends_at <= now()
    and not exists (select 1 from ops.jobs j where j.kind = 'ops.support_visit_lapse' and j.key = v.id::text)
$$;
