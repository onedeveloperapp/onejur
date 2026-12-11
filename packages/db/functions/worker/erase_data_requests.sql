-- The requests of people over their data answered before the term (class pedidos_de_dados).
-- Called by worker.retention with the instant its class keeps from. Answers how many rows left.
create or replace function worker.erase_data_requests(p_before timestamptz) returns int
language sql volatile security definer set search_path = ''
as $$
  with gone as (
    delete from core.person_data_requests q where q.closed_at < p_before returning 1
  )
  select count(*)::int from gone
$$;
