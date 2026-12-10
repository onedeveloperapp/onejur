-- core.support_access_lapse is due for every open authorization past its end with no job for it (I: one probe of
-- support_authorizations_due).
create or replace function worker.reconcile_support_access_lapse() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('core.support_access_lapse', a.id::text, a.org_id, '{}'::jsonb, a.ends_at))::int
  from core.support_authorizations a
  where a.ended_at is null and a.ends_at <= now()
    and not exists (select 1 from ops.jobs j where j.kind = 'core.support_access_lapse' and j.key = a.id::text)
$$;
