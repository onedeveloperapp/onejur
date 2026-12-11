-- The bell's notices past their term (class sino), read or not.
-- Called by worker.retention with the instant its class keeps from. Answers how many rows left.
create or replace function worker.erase_notifications(p_before timestamptz) returns int
language sql volatile security definer set search_path = ''
as $$
  with gone as (
    delete from msg.notifications n where n.created_at < p_before returning 1
  )
  select count(*)::int from gone
$$;
