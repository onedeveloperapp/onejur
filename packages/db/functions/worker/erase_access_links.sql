-- The links that expired or were revoked before the term (class links); a link with no end stays.
-- Called by worker.retention with the instant its class keeps from. Answers how many rows left.
create or replace function worker.erase_access_links(p_before timestamptz) returns int
language sql volatile security definer set search_path = ''
as $$
  with gone as (
    delete from core.access_links l where least(l.revoked_at, l.expires_at) < p_before returning 1
  )
  select count(*)::int from gone
$$;
