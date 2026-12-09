-- The worker's reservation (docs/PLANO.md 4.5): due jobs of the kinds this build knows (an unknown kind waits, never
-- dies), lane by lane within each lane's concurrency, never a subject already running, within a kind's cap per firm,
-- with skip locked. One lane is reserved at a time (a transaction lock), so two reservations never overfill it.
create or replace function worker.claim(p_worker text, p_kinds text[], p_lanes text[] default null, p_limit int default 10)
returns table (
  id bigint,
  kind text,
  lane text,
  org_id uuid,
  key text,
  payload jsonb,
  attempts int,
  locked_until timestamptz
)
language plpgsql volatile security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  l record;
  v_slots int;
  v_taken int := 0;
  v_rows int;
begin
  for l in
    select ln.lane, ln.concurrency from ops.lanes ln
    where ln.enabled and (p_lanes is null or ln.lane = any (p_lanes))
    order by ln.lane
  loop
    exit when v_taken >= p_limit;
    perform pg_advisory_xact_lock(hashtext('ops.jobs.claim:' || l.lane));
    select l.concurrency - count(*)::int into v_slots from ops.jobs r where r.state = 'running' and r.lane = l.lane;
    v_slots := least(v_slots, p_limit - v_taken);
    continue when v_slots <= 0;
    return query
    with picked as (
      select j.id
      from ops.jobs j
      join ops.job_kinds k on k.kind = j.kind and k.enabled
      where j.state = 'queued' and j.lane = l.lane and j.run_at <= now() and j.kind = any (p_kinds)
        and not exists (select 1 from ops.jobs r where r.kind = j.kind and r.key = j.key and r.state = 'running')
        and (k.per_firm_cap is null or j.org_id is null or (
          select count(*) from ops.jobs r where r.kind = j.kind and r.org_id = j.org_id and r.state = 'running'
        ) < k.per_firm_cap)
      order by j.run_at, j.id
      limit v_slots
      for update of j skip locked
    )
    update ops.jobs j
    set state = 'running',
        attempts = j.attempts + 1,
        locked_by = p_worker,
        locked_until = now() + make_interval(secs => k.lease_seconds),
        updated_at = now()
    from picked, ops.job_kinds k
    where j.id = picked.id and k.kind = j.kind
    returning j.id, j.kind, j.lane, j.org_id, j.key, j.payload, j.attempts, j.locked_until;
    get diagnostics v_rows = row_count;
    v_taken := v_taken + v_rows;
  end loop;
end
$$;
