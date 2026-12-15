-- The worker's own look at the platform (docs/PLANO.md 4.5, "A batida"; parity OP-052, OP-A13), run by ops.health_probe
-- every ten minutes: each condition past its line becomes an alert (private.alert_count), and the tick's
-- private.alerts_raise tells the operators once per condition and hour. What the worker cannot see of itself (its own
-- silence, a database that does not answer) is the Vercel's watch's, at /api/vigia. The lines are configuration
-- (ref.settings): health_queue_minutes, health_silent_minutes, health_ai_factor, health_ai_floor_usd, djen_late_hours,
-- calendar_alert_days (and calendar_next_month, read by private.calendars_owed).
-- No personal data: lanes, kinds, processes and counts.
create or replace function worker.health_check() returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_knobs jsonb := private.knobs();
  v_queue_minutes int := coalesce((v_knobs ->> 'health_queue_minutes')::int, 15);
  v_silent_minutes int := coalesce((v_knobs ->> 'health_silent_minutes')::int, 15);
  v_ai_factor numeric := coalesce((v_knobs ->> 'health_ai_factor')::numeric, 3);
  v_ai_floor numeric := coalesce((v_knobs ->> 'health_ai_floor_usd')::numeric, 5);
  v_djen_hours int := coalesce((v_knobs ->> 'djen_late_hours')::int, 24);
  v_calendar_days int := coalesce((v_knobs ->> 'calendar_alert_days')::int, 7);
  v_day_start timestamptz := date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo';
  v_found jsonb := '{}'::jsonb;
  r record;
  v_today numeric;
  v_usual numeric;
  v_djen int;
begin
  -- A lane whose due work waits longer than the line: the processes that take it are stuck or too few.
  for r in
    select j.lane, count(*)::int as n
    from ops.jobs j
    where j.state = 'queued' and j.run_at < now() - make_interval(mins => v_queue_minutes)
    group by j.lane
  loop
    perform private.alert_count('queue_deep', r.lane, r.n::text);
    v_found := v_found || jsonb_build_object('queue_deep', coalesce(v_found -> 'queue_deep', '[]'::jsonb) || to_jsonb(r.lane));
  end loop;

  -- A periodic kind whose run is late: no process that knows it ticked since it was due.
  for r in
    select s.kind from ops.schedules s
    where s.enabled and s.next_run < now() - make_interval(mins => v_silent_minutes)
  loop
    perform private.alert_count('schedule_late', r.kind, null);
    v_found := v_found || jsonb_build_object('schedule_late', coalesce(v_found -> 'schedule_late', '[]'::jsonb) || to_jsonb(r.kind));
  end loop;

  -- A kind whose last three runs all failed: it is failing, even while its jobs still have tries left.
  for r in
    select k.kind, (array_agg(x.error_code order by x.finished_at desc))[1] as code
    from ops.job_kinds k
    cross join lateral (
      select jr.outcome, jr.error_code, jr.finished_at from ops.job_runs jr
      where jr.kind = k.kind and jr.finished_at > now() - interval '1 day'
      order by jr.finished_at desc limit 3
    ) x
    group by k.kind
    having count(*) = 3 and bool_and(x.outcome in ('retry', 'dead', 'lease_expired'))
  loop
    perform private.alert_count('job_failing', r.kind, r.code);
    v_found := v_found || jsonb_build_object('job_failing', coalesce(v_found -> 'job_failing', '[]'::jsonb) || to_jsonb(r.kind));
  end loop;

  -- Another process that beat in the last week and stopped: the browser, the copies (the worker's own silence is the
  -- watch's to tell).
  for r in
    select b.process from ops.worker_beats b
    where b.at < now() - make_interval(mins => v_silent_minutes) and b.at > now() - interval '7 days'
  loop
    perform private.alert_count('process_silent', r.process, null);
    v_found := v_found || jsonb_build_object('process_silent', coalesce(v_found -> 'process_silent', '[]'::jsonb) || to_jsonb(r.process));
  end loop;

  -- The DJEN's registrations not read past their line, or failing again and again: publications may be missing.
  select count(*)::int into v_djen from lawsuits.djen_reads d
  where (d.last_at is not null and d.last_at < now() - make_interval(hours => v_djen_hours))
     or (d.failed_at is not null and d.attempts >= 3);
  if v_djen > 0 then
    perform private.alert_count('djen_late', 'inscricoes', v_djen::text);
    v_found := v_found || jsonb_build_object('djen_late', v_djen);
  end if;

  -- A state court with lawsuits in course whose forensic calendar of this year, or of the next from November, nobody
  -- checked (TB-A05): told once per court and year every calendar_alert_days (7 when unset), until the operator
  -- checks it in /admin/calendario. The key names the court and the year; the code, the lawsuits in course there.
  for r in select o.court, o.year, o.lawsuits from private.calendars_owed() o loop
    continue when exists (select 1 from ops.alerts a
                          where a.kind = 'calendar_missing' and a.key = r.court || ' ' || r.year::text
                            and a.first_at > now() - make_interval(days => v_calendar_days));
    perform private.alert_count('calendar_missing', r.court || ' ' || r.year::text, r.lawsuits::text);
    v_found := v_found || jsonb_build_object('calendar_missing',
      coalesce(v_found -> 'calendar_missing', '[]'::jsonb) || to_jsonb(r.court || ' ' || r.year::text));
  end loop;

  -- The AI spent today well above a usual day (the median of the 14 days before), and above a floor.
  select coalesce(sum(r2.cost_usd_micros), 0) / 1e6 into v_today from ai.runs r2 where r2.started_at >= v_day_start;
  select coalesce(percentile_cont(0.5) within group (order by d.usd), 0) into v_usual
  from (
    select date_trunc('day', r3.started_at at time zone 'America/Sao_Paulo') as day, sum(r3.cost_usd_micros) / 1e6 as usd
    from ai.runs r3
    where r3.started_at >= v_day_start - interval '14 days' and r3.started_at < v_day_start
    group by 1
  ) d;
  if v_today > v_ai_floor and v_today > v_usual * v_ai_factor then
    perform private.alert_count('ai_spend', 'dia', round(v_today, 2)::text);
    v_found := v_found || jsonb_build_object('ai_spend', round(v_today, 2));
  end if;

  return v_found;
end
$$;
