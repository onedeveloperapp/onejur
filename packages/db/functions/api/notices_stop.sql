-- A person of the firm stops a person's process notices because the client asked, or takes them back (parity AT-058;
-- the owner, 2026-11-03): any person of the firm, in a session with the second factor, for a person of the case.
create or replace function api.notices_stop(p_case uuid, p_person uuid, p_stop boolean) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  if not exists (select 1 from cases.parties x join cases.cases c on c.id = x.case_id
                 where x.case_id = p_case and x.person_id = p_person and c.org_id = firm) then
    raise exception 'person_not_found' using errcode = 'P0002';
  end if;
  return private.notices_stop(firm, p_case, p_person, p_stop, 'firm');
end
$$;
