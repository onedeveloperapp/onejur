-- Ends the live links of a case, or of one claimant of it, with why (parity CA-063): the row says when, who and why,
-- and its token stops opening at once. Returns how many ended.
create or replace function private.client_link_end(p_case uuid, p_party uuid, p_reason text, p_by uuid) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v int;
begin
  with ended as (
    update cases.client_link_state s set ended_at = now(), ended_by = p_by, end_reason = p_reason
    where s.case_id = p_case and (p_party is null or s.party_id = p_party) and s.ended_at is null
    returning s.access_link_id
  ), revoked as (
    update core.access_links l set revoked_at = now()
    from ended e where l.id = e.access_link_id and l.revoked_at is null
    returning 1
  )
  select count(*)::int into v from ended;
  return v;
end
$$;
