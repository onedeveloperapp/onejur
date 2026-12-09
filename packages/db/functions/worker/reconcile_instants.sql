-- The tick's net of the kinds by stored instant (docs/PLANO.md 4.5): each kind of this process that names a
-- reconciler probes its partial index for the instants already due that have no job, and enqueues them. One probe
-- per kind; finding anything means the queue lost work, and the operator hears of it (alert work_reconciled).
create or replace function worker.reconcile_instants(p_kinds text[]) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  k ops.job_kinds;
  v int;
  v_total int := 0;
begin
  for k in
    select * from ops.job_kinds x
    where x.trigger = 'I' and x.enabled and x.reconciler is not null and x.kind = any (p_kinds)
  loop
    execute 'select ' || k.reconciler::text into v;
    if coalesce(v, 0) > 0 then
      perform private.alert_count('work_reconciled', k.kind, v::text);
      v_total := v_total + v;
    end if;
  end loop;
  return v_total;
end
$$;
