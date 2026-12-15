-- The door of the list of /casos to a cut of the control (parity TR-054, TR-055): whether a case is in the cut, by the
-- same match the control counts with (private.gestao_cut_match), reading what the court did in the case only when the
-- cut asks for it. The list calls it only when it has a cut.
create or replace function private.gestao_case_cut_ok(
  p_cut jsonb,
  p_case uuid,
  p_is_test boolean,
  p_step text,
  p_step_since timestamptz,
  p_holder text
) returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare
  v record;
begin
  if p_cut is null or p_cut = '{}'::jsonb then
    return true;
  end if;
  if p_cut ?| array['moved_since', 'quiet_before', 'never_read'] then
    select * into v from private.gestao_case_court(p_case);
    return private.gestao_cut_match(p_cut, p_is_test, p_step, p_step_since, p_holder, v.in_court, v.moved_on,
      v.active_on, v.never_read);
  end if;
  return private.gestao_cut_match(p_cut, p_is_test, p_step, p_step_since, p_holder, null, null, null, null);
end
$$;
