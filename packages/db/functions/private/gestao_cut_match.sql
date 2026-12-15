-- Whether a case is in a cut of the control of the cases (parity TR-054, TR-055): the one rule a number of
-- /controladoria and the list of /casos it opens share, so a number always opens a list of the size it says. The cut
-- names only what it keeps: `real` (no test case), `step` (at that step of its way, before the court), `before` (a day
-- of Brasília: it reached its step before it; the day comes from the rule estoque-v1, never computed here), `holder`
-- (with whom the case is), and, of the cases in court, `moved_since` (a lawsuit moved on or after the day),
-- `quiet_before` (nothing happened in them since before the day) and `never_read`. Every day comes in, computed by the
-- caller: this only compares. No SET clause and no sub-select, so the planner inlines it into a count.
create or replace function private.gestao_cut_match(
  p_cut jsonb,
  p_is_test boolean,
  p_step text,
  p_step_since timestamptz,
  p_holder text,
  p_in_court boolean,
  p_moved_on date,
  p_active_on date,
  p_never_read boolean
) returns boolean
language sql stable
as $$
  select (coalesce((p_cut ->> 'real')::boolean, false) is false or not p_is_test)
    and (not (p_cut ? 'step') or (p_step is not distinct from p_cut ->> 'step' and p_holder is distinct from 'court'))
    and (not (p_cut ? 'before')
         or coalesce((p_step_since at time zone 'America/Sao_Paulo')::date < (p_cut ->> 'before')::date, false))
    and (not (p_cut ? 'holder') or p_holder is not distinct from p_cut ->> 'holder')
    and (not (p_cut ?| array['moved_since', 'quiet_before', 'never_read']) or coalesce(p_in_court, false))
    and (not (p_cut ? 'moved_since') or coalesce(p_moved_on >= (p_cut ->> 'moved_since')::date, false))
    and (not (p_cut ? 'quiet_before') or coalesce(p_active_on < (p_cut ->> 'quiet_before')::date, false))
    and (coalesce((p_cut ->> 'never_read')::boolean, false) is false or coalesce(p_never_read, false))
$$;
