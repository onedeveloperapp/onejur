-- The hourly net of the kinds by event (docs/PLANO.md 4.5: the queue is never the truth). Called by ops.reconcile:
-- with no kind (the schedule's run) it enqueues one ops.reconcile per kind by event that names a reconciler, so each
-- runs, fails and is recorded on its own; with a kind it runs that kind's set query, which enqueues what is due and
-- has no job. Finding anything means the queue lost work: the operator hears of it (alert work_reconciled). Answers
-- how many jobs it enqueued.
create or replace function worker.reconcile(p_kind text) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  k ops.job_kinds;
  v int;
begin
  if coalesce(p_kind, '') = '' then
    select count(private.enqueue('ops.reconcile', x.kind))::int into v
    from ops.job_kinds x
    where x.trigger = 'E' and x.enabled and x.reconciler is not null;
    return v;
  end if;
  select * into k from ops.job_kinds x where x.kind = p_kind;
  if not found or not k.enabled or k.reconciler is null then
    return 0;
  end if;
  -- The reconciler is a function the generated seed names and the cast checked; no person writes it.
  execute 'select ' || k.reconciler::text into v;
  if coalesce(v, 0) > 0 then
    perform private.alert_count('work_reconciled', k.kind, v::text);
  end if;
  return coalesce(v, 0);
end
$$;
