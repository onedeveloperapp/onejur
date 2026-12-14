-- lawsuits.judgment_paths is due for every lawsuit with a sentence or judgment of appeal kept and no ways shown for it,
-- with no job (E: the hourly net).
create or replace function worker.reconcile_judgment_paths() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('lawsuits.judgment_paths', f.lawsuit_id::text, f.org_id))::int
  from (select distinct on (x.lawsuit_id) x.* from lawsuits.facts x
        where x.kind in ('sentenca', 'acordao') and x.status = 'kept' order by x.lawsuit_id, x.created_at desc) f
  where not exists (select 1 from lawsuits.judgment_paths p where p.fact_id = f.id)
    and not exists (select 1 from ops.jobs j where j.kind = 'lawsuits.judgment_paths' and j.key = f.lawsuit_id::text)
$$;
