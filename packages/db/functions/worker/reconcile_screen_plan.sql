-- filing.screen_plan is due for every screen the extension asked to read in the last ten minutes and not answered,
-- with no job (E: the hourly net).
create or replace function worker.reconcile_screen_plan() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('filing.screen_plan', p.id::text, p.org_id))::int
  from filing.screen_plans p
  where p.status = 'waiting' and p.created_at > now() - interval '10 minutes'
    and not exists (select 1 from ops.jobs j where j.kind = 'filing.screen_plan' and j.key = p.id::text)
$$;
