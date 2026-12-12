-- The net of msg.push: none. A browser's notice is best effort and said again by the bell and the attendance; sending a
-- lost one late, or twice, would only disturb the person (parity AT-054).
create or replace function worker.reconcile_push() returns int
language sql stable security definer set search_path = ''
as $$
  select 0
$$;
