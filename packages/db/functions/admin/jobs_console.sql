-- The queue in the operator's console (parity OP-053), in one value and with nothing of what a job carries (never its
-- key or its payload): the jobs that died, by kind and error; the late ones (due for five minutes, or with a lease
-- that ended) and the ones waiting to try again; the periodic kinds with their next run and how the last one ended;
-- what the hourly nets had to correct in seven days; what ran in a day, by kind, and the failures of a week; and the
-- worker's beat with its lanes.
create or replace function admin.jobs_console() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'worker_late', private.worker_late(),
    'processes', (
      select coalesce(jsonb_agg(jsonb_build_object('process', b.process, 'host', b.host, 'commit', b.commit, 'at', b.at)
                                order by b.process), '[]'::jsonb)
      from ops.worker_beats b
    ),
    'lanes', (
      select coalesce(jsonb_agg(jsonb_build_object('lane', l.lane, 'enabled', l.enabled, 'concurrency', l.concurrency,
                                                   'running', q.running, 'due', q.due) order by l.lane), '[]'::jsonb)
      from ops.lanes l
      cross join lateral (
        select count(*) filter (where j.state = 'running')::int as running,
               count(*) filter (where j.state = 'queued' and j.run_at <= now())::int as due
        from ops.jobs j where j.lane = l.lane
      ) q
    ),
    'dead', (
      select coalesce(jsonb_agg(jsonb_build_object('kind', d.kind, 'code', d.code, 'count', d.n, 'firms', d.firms,
                                                   'first_at', d.first_at, 'last_at', d.last_at)
                                order by d.last_at desc), '[]'::jsonb)
      from (
        select j.kind, coalesce(j.last_error_code, '') as code, count(*)::int as n,
               coalesce(jsonb_agg(distinct f.name) filter (where f.id is not null), '[]'::jsonb) as firms,
               min(j.updated_at) as first_at, max(j.updated_at) as last_at
        from ops.jobs j left join core.firms f on f.id = j.org_id
        where j.state = 'dead'
        group by 1, 2
      ) d
    ),
    'late', (
      select coalesce(jsonb_agg(jsonb_build_object('kind', l.kind, 'state', l.state, 'count', l.n, 'since', l.since,
                                                   'stopped', l.stopped) order by l.since), '[]'::jsonb)
      from (
        select j.kind, j.state, count(*)::int as n, min(coalesce(j.locked_until, j.run_at)) as since,
               bool_or(not (k.enabled and n.enabled)) as stopped
        from ops.jobs j join ops.job_kinds k on k.kind = j.kind join ops.lanes n on n.lane = j.lane
        where (j.state = 'queued' and j.run_at < now() - interval '5 minutes')
           or (j.state = 'running' and j.locked_until < now())
        group by 1, 2
      ) l
    ),
    'retrying', (
      select coalesce(jsonb_agg(jsonb_build_object('kind', r.kind, 'code', r.code, 'count', r.n, 'next_at', r.next_at)
                                order by r.next_at), '[]'::jsonb)
      from (
        select j.kind, coalesce(j.last_error_code, '') as code, count(*)::int as n, min(j.run_at) as next_at
        from ops.jobs j
        where j.state = 'queued' and j.attempts > 0 and j.run_at > now()
        group by 1, 2
      ) r
    ),
    'schedules', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'kind', s.kind, 'every', extract(epoch from s.cadence)::int, 'next_run', s.next_run, 'last_run', s.last_run,
               'enabled', s.enabled and k.enabled, 'outcome', r.outcome, 'code', r.error_code, 'ended_at', r.finished_at)
               order by s.kind), '[]'::jsonb)
      from ops.schedules s join ops.job_kinds k on k.kind = s.kind
      left join lateral (
        select x.outcome, x.error_code, x.finished_at from ops.job_runs x
        where x.kind = s.kind and x.key = ''
        order by x.finished_at desc limit 1
      ) r on true
    ),
    'nets', (
      select coalesce(jsonb_agg(jsonb_build_object('net', a.kind, 'kind', a.key, 'times', a.times, 'last_at', a.last_at)
                                order by a.last_at desc), '[]'::jsonb)
      from (
        select x.kind, x.key, sum(x.count)::int as times, max(x.last_at) as last_at
        from ops.alerts x
        where x.kind in ('work_reconciled', 'attention_reconciled') and x.window_start > now() - interval '7 days'
        group by 1, 2
      ) a
    ),
    'day', (
      select coalesce(jsonb_agg(jsonb_build_object('kind', d.kind, 'done', d.done, 'failed', d.failed, 'ms', d.ms,
                                                   'last_at', d.last_at) order by d.last_at desc), '[]'::jsonb)
      from (
        select x.kind, count(*) filter (where x.outcome = 'done')::int as done,
               count(*) filter (where x.outcome in ('retry', 'dead', 'lease_expired'))::int as failed,
               round(percentile_cont(0.5) within group (
                 order by extract(epoch from x.finished_at - x.started_at) * 1000))::bigint as ms,
               max(x.finished_at) as last_at
        from ops.job_runs x
        where x.finished_at > now() - interval '24 hours'
        group by x.kind
      ) d
    ),
    'failures', (
      select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'kind', r.kind, 'firm', f.name, 'outcome', r.outcome,
                                                   'code', r.error_code, 'attempt', r.attempt, 'at', r.finished_at)
                                order by r.finished_at desc, r.id desc), '[]'::jsonb)
      from (
        select * from ops.job_runs x
        where x.outcome in ('retry', 'dead', 'lease_expired') and x.finished_at > now() - interval '7 days'
        order by x.finished_at desc, x.id desc limit 20
      ) r
      left join core.firms f on f.id = r.org_id
    )
  );
end
$$;
