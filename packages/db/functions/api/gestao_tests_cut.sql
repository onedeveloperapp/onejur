-- The cut of who the firm's numbers count (parity TR-055), for a person of the firm: while the firm has no real case,
-- or when asked, its test cases count too and the cut is none; once it has one, the cut keeps only the real cases. The
-- control's numbers and the lists of /casos they open take the same cut, so a number opens a list of its size.
create or replace function api.gestao_tests_cut(p_tests boolean) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select case when private.firm() is null or coalesce(p_tests, false)
                   or not private.gestao_has_real_case(private.firm()) then null
              else '{"real": true}'::jsonb end
$$;
