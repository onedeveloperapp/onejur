-- The client stops the process notices on their link, or takes them back (parity AT-058; the owner, 2026-11-03).
create or replace function api.link_notices(p_token text, p_stop boolean) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s cases.client_link_state := private.client_link_open(p_token);
begin
  return private.notices_stop(s.org_id, s.case_id,
    (select x.person_id from cases.parties x where x.id = s.party_id), p_stop, 'link');
end
$$;
