-- Whether a firm has a case that is not a test (parity TR-055): while it has none, the numbers count its test cases
-- and say so; once it has one, they leave the test cases out unless a person asks for them.
create or replace function private.gestao_has_real_case(p_org uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from cases.cases c where c.org_id = p_org and not c.is_test)
$$;
