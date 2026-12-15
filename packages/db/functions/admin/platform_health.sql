-- The platform's health at the top of the operator's console (docs/PLANO.md F9; parity OP-052): each process's last
-- beat, the queue (due now, waiting past the line, dead), the alerts of the last 24 hours by kind, and the DJEN's
-- registrations late; the copies' last runs join when they exist. Read at each visit, with no personal data.
create or replace function admin.platform_health() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_knobs jsonb := private.knobs();
  v_queue_minutes int := coalesce((v_knobs ->> 'health_queue_minutes')::int, 15);
  v_silent_minutes int := coalesce((v_knobs ->> 'health_silent_minutes')::int, 15);
  v_djen_hours int := coalesce((v_knobs ->> 'djen_late_hours')::int, 24);
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'silent_minutes', v_silent_minutes,
    'processes', coalesce((
      select jsonb_agg(jsonb_build_object('process', b.process, 'at', b.at,
                                          'minutes', floor(extract(epoch from now() - b.at) / 60)::int,
                                          'late', b.at < now() - make_interval(mins => v_silent_minutes))
                       order by b.process)
      from ops.worker_beats b where b.at > now() - interval '7 days'
    ), '[]'::jsonb),
    'due', (select count(*) from ops.jobs j where j.state = 'queued' and j.run_at <= now()),
    'waiting', (select count(*) from ops.jobs j
                where j.state = 'queued' and j.run_at < now() - make_interval(mins => v_queue_minutes)),
    'dead', (select count(*) from ops.jobs j where j.state = 'dead'),
    'alerts', coalesce((
      select jsonb_agg(jsonb_build_object('kind', x.kind, 'count', x.n) order by x.n desc, x.kind)
      from (select a.kind, sum(a.count)::int as n from ops.alerts a
            where a.window_start > now() - interval '24 hours' group by a.kind) x
    ), '[]'::jsonb),
    'djen_late', (select count(*) from lawsuits.djen_reads d
                  where (d.last_at is not null and d.last_at < now() - make_interval(hours => v_djen_hours))
                     or (d.failed_at is not null and d.attempts >= 3))
  );
end
$$;
