-- The invitations that ended (accepted, revoked or expired) before the term (class convites).
-- Called by worker.retention with the instant its class keeps from. Answers how many rows left.
create or replace function worker.erase_invitations(p_before timestamptz) returns int
language sql volatile security definer set search_path = ''
as $$
  with gone as (
    delete from core.invitations i
    where least(i.accepted_at, i.revoked_at, i.expires_at) < p_before returning 1
  )
  select count(*)::int from gone
$$;
