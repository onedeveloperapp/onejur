-- What the bucket outside keeps of the dumps (ref.settings backup_keep_nights, 30): the done dumps older than that, whose
-- object the copies' process removes, and when the oldest dump kept was made, before which no erasure line is needed
-- any more. Answers {expired: [{id, object_key}], oldest_kept}.
create or replace function worker.backup_keep() returns jsonb
language sql stable security definer set search_path = ''
as $$
  with knobs as (
    select make_interval(days => coalesce((private.knobs() ->> 'backup_keep_nights')::int, 30)) as keep
  )
  select jsonb_build_object(
    'expired', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'object_key', r.object_key) order by r.id)
      from ops.backup_runs r, knobs k
      where r.kind = 'dump' and r.state = 'done' and r.removed_at is null and r.started_at < now() - k.keep
    ), '[]'::jsonb),
    'oldest_kept', (
      select min(r.started_at) from ops.backup_runs r, knobs k
      where r.kind = 'dump' and r.state = 'done' and r.removed_at is null and r.started_at >= now() - k.keep
    ))
$$;
