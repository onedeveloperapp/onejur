-- The net of mkt.content_plan (I): a firm whose Conteúdo is set up and whose plan is due, with no job, gets one at its
-- own instant. Returns how many it enqueued.
create or replace function worker.reconcile_content_plan() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('mkt.content_plan', s.org_id::text, s.org_id, '{}'::jsonb, s.plan_at))::int
  from mkt.settings s
  where s.plan_at <= now() and s.content_since is not null
    and not exists (select 1 from ops.jobs j where j.kind = 'mkt.content_plan' and j.key = s.org_id::text)
$$;
