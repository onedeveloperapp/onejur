-- OneJur's wait dropped once OneJur held it past the 24 hours in which it may write (msg.wait_window; parity AT-052):
-- only while it is still open, OneJur's, and that old. Returns whether it was dropped.
create or replace function worker.wait_window(p_wait uuid) returns boolean
language sql volatile security definer set search_path = ''
as $$
  with d as (
    update msg.waits set dropped_at = now(), dropped_why = 'window'
    where id = p_wait and ended_at is null and dropped_at is null and owner = 'onejur'
      and started_at <= now() - interval '24 hours'
    returning 1)
  select exists (select 1 from d)
$$;
