-- Turns the alerts past their limit into one e-mail to the operators per condition and hour (docs/PLANO.md 4.5): the
-- app's failures of a route or an action in a window of 15 minutes (ref.settings alert_app_failure, 5 when unset) and
-- the jobs that died (alert_job_dead, 1) and the work a net found the queue had lost (alert_work_reconciled, 1). The
-- numbers go on the notice (params), so every try, and a send the net asks again, writes the same e-mail.
-- Called by the tick; one probe of a partial index when no alert is open. An alert under its limit stays open for an
-- hour, in case its window grows past it.
create or replace function private.alerts_raise() returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  a ops.alerts;
  v_knobs jsonb := private.knobs();
  v_limit int;
  v_notice bigint;
  v_raised int := 0;
begin
  for a in
    select * from ops.alerts where sent_at is null and window_start > now() - interval '1 hour'
    for update skip locked
  loop
    v_limit := coalesce((v_knobs ->> ('alert_' || a.kind))::int, case a.kind when 'app_failure' then 5 else 1 end);
    continue when a.count < v_limit;
    v_notice := private.notice_reserve(
      'ops.alert', null, 'email', 'alert', a.kind || ':' || a.key, 'operators',
      to_char(date_trunc('hour', a.window_start at time zone 'UTC'), 'YYYY-MM-DD"T"HH24'),
      jsonb_build_object('alert', a.kind, 'key', a.key, 'code', a.code, 'count', a.count, 'window_start', a.window_start)
    );
    if v_notice is not null then
      perform private.enqueue('ops.email_send', v_notice::text, null);
      v_raised := v_raised + 1;
    end if;
    update ops.alerts set sent_at = now() where id = a.id;
  end loop;
  return v_raised;
end
$$;
