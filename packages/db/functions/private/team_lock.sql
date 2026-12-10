-- One change of a firm's team at a time (parity ID-017, ID-019): inviting, accepting, changing, removing, leaving and
-- transferring take this lock first, so a seat is never counted twice and a firm never ends without its titular.
create or replace function private.team_lock(p_org uuid) returns void
language sql volatile
as $$
  select pg_advisory_xact_lock(hashtextextended('team:' || p_org::text, 0))
$$;
