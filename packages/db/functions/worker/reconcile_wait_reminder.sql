-- filing.wait_reminder is due for every package ready with no filing whose next round's day came, with no job (I: at
-- every tick).
create or replace function worker.reconcile_wait_reminder() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('filing.wait_reminder', k.id::text, k.org_id))::int
  from filing.packages k
  where k.status = 'built' and k.ready_at is not null and cardinality(k.holds) = 0 and k.hold_rule is not null
    and k.waits_told < coalesce(((select private.knobs()) ->> 'filing_wait_rounds')::int, 3)
    and private.filing_wait_due(k.ready_at, k.waits_told + 1) <= now()
    and not exists (select 1 from filing.submissions s where s.package_id = k.id
                    and s.state in ('reserved', 'sending', 'unknown', 'filed'))
    and not exists (select 1 from ops.jobs j where j.kind = 'filing.wait_reminder' and j.key = k.id::text)
$$;
