-- The erasures' lines already outside and older than every copy kept (class registro_de_apagamentos): no restore needs
-- them any more. Called by worker.retention with the instant its class keeps from. Answers how many rows left.
create or replace function worker.erase_erasure_lines(p_before timestamptz) returns int
language sql volatile security definer set search_path = ''
as $$
  with gone as (
    delete from ops.erasure_lines l where l.logged_at is not null and l.logged_at < p_before returning 1
  )
  select count(*)::int from gone
$$;
