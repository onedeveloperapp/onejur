-- Counts a failure of the app (a route or an action, its code) in its window of 15 minutes (C21): no personal data.
create or replace function private.alert_count(p_kind text, p_key text, p_code text default null) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_count int;
begin
  insert into ops.alerts (kind, key, window_start, code, count)
  values (p_kind, left(p_key, 200), date_bin(interval '15 minutes', now(), timestamptz '2000-01-01'), left(p_code, 64), 1)
  on conflict (kind, key, window_start) do update
  set count = ops.alerts.count + 1, last_at = now(), code = coalesce(excluded.code, ops.alerts.code)
  returning count into v_count;
  return v_count;
end
$$;
