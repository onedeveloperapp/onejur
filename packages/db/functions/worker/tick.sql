-- One statement a minute, and the only one of an idle minute (docs/PLANO.md 4.5): the process's beat, the periodic
-- kinds that are due turned into jobs (late means postponed, never lost: one run, and the next a cadence later), the
-- stored instants already due that lost their job enqueued again (worker.reconcile_instants, one probe per kind), the
-- expired leases given back, the marks folded if nobody folded them, the alerts past their limit told to the operators,
-- and when to wake next for the kinds this process knows.
drop function if exists worker.tick(text, text, text, text[]);
create or replace function worker.tick(
  p_process text,
  p_kinds text[],
  p_host text default null,
  p_commit text default null,
  p_lanes text[] default '{}'
) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s ops.schedules;
  j ops.jobs;
  v_scheduled int := 0;
  v_expired int := 0;
  v_folded int;
  v_alerts int;
  v_reconciled int;
begin
  -- The fold, if nobody folded since the last write: one index probe when no firm is dirty.
  v_folded := worker.fold_marks(200);
  -- A send left in sending past every try of its job (ops.email_send spans about ten minutes) is unconfirmed, never
  -- sent again.
  perform worker.notices_unconfirm(interval '30 minutes');
  -- The alerts past their limit, once per condition and hour: one index probe when none is open.
  v_alerts := private.alerts_raise();

  insert into ops.worker_beats (process, host, commit, lanes, at)
  values (p_process, p_host, p_commit, coalesce(p_lanes, '{}'), now())
  on conflict (process) do update set host = excluded.host, commit = excluded.commit, lanes = excluded.lanes, at = now();

  for s in select * from ops.schedules where enabled and next_run <= now() and kind = any (p_kinds) for update skip locked loop
    perform private.enqueue(s.kind, '', null, '{}'::jsonb, now());
    update ops.schedules
    set last_run = now(),
        next_run = case when s.next_run + s.cadence > now() then s.next_run + s.cadence else now() + s.cadence end
    where kind = s.kind;
    v_scheduled := v_scheduled + 1;
  end loop;

  v_reconciled := worker.reconcile_instants(p_kinds);

  for j in select * from ops.jobs where state = 'running' and locked_until < now() for update skip locked loop
    perform private.job_retry_or_kill(j, 'lease_expired', true, 'lease_expired');
    v_expired := v_expired + 1;
  end loop;

  return jsonb_build_object(
    'scheduled', v_scheduled,
    'expired', v_expired,
    'reconciled', v_reconciled,
    'folded', v_folded,
    'alerts', v_alerts,
    'next_due', worker.next_due(p_kinds)
  );
end
$$;
