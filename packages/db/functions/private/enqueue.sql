-- The one way into the queue (rule 6; docs/PLANO.md 4.5): a command, a webhook or the worker enqueues in the
-- transaction of its act, so the work exists exactly when the act committed. A second enqueue of a kind and subject
-- does nothing while the first waits, except bring its time forward; with the subject running it makes a new waiting
-- row. Work due now wakes the worker (NOTIFY on "jobs" with the lane). A person enqueues only for their own firm.
create or replace function private.enqueue(
  p_kind text,
  p_key text default '',
  p_org uuid default null,
  p_payload jsonb default '{}'::jsonb,
  p_run_at timestamptz default null
) returns bigint
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_lane text;
  v_run_at timestamptz := coalesce(p_run_at, now());
  v_id bigint;
begin
  select k.lane into v_lane from ops.job_kinds k where k.kind = p_kind;
  if v_lane is null then
    raise exception 'job_kind_unknown' using errcode = '22023', detail = p_kind;
  end if;
  if auth.uid() is not null and p_org is not null and p_org is distinct from private.firm() then
    raise exception 'job_other_firm' using errcode = '42501';
  end if;
  insert into ops.jobs (kind, lane, org_id, key, payload, run_at)
  values (p_kind, v_lane, p_org, coalesce(p_key, ''), coalesce(p_payload, '{}'::jsonb), v_run_at)
  on conflict (kind, key) where state = 'queued'
  do update set run_at = least(ops.jobs.run_at, excluded.run_at), updated_at = now()
  returning id into v_id;
  if v_run_at <= now() then
    perform pg_notify('jobs', v_lane);
  end if;
  return v_id;
end
$$;
