-- The case a person of the firm acts on in its account (parity CA-030, CA-031): of their firm, at aal2, never in a
-- support visit. Returns the case, locked.
create or replace function private.account_case_writer(p_case uuid) returns cases.cases
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c cases.cases;
begin
  if auth.uid() is null or private.firm() is null then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  if not private.aal_ok() then
    raise exception 'factor_due' using errcode = '42501';
  end if;
  select * into c from cases.cases x where x.id = p_case and x.org_id = private.firm() for update;
  if not found then
    raise exception 'case_not_found' using errcode = 'P0002';
  end if;
  return c;
end
$$;
