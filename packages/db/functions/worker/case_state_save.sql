-- What the rule of the case decided, stored (docs/PLANO.md 4.2, E6): the worker writes it with the revision of the
-- facts it read and the rule's version. SQL checks only the shape (the columns' checks); a state older than the one
-- stored (a lower revision) is not written over it. Returns whether it was written.
create or replace function worker.case_state_save(p_case uuid, p_state jsonb, p_rev bigint) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_org uuid;
  v_written int;
begin
  select c.org_id into v_org from cases.cases c where c.id = p_case;
  if v_org is null then
    return false;
  end if;
  insert into cases.case_state as s (case_id, org_id, holder, why, step, step_since, stagnant_after, next_change_at,
                                     flags, lines, tab_marks, rule_version, computed_rev, computed_at)
  values (p_case, v_org, p_state ->> 'holder', p_state ->> 'why', p_state ->> 'step',
          (p_state ->> 'stepSince')::timestamptz, (p_state ->> 'stagnantAfter')::timestamptz,
          (p_state ->> 'nextChangeAt')::timestamptz,
          array(select jsonb_array_elements_text(coalesce(p_state -> 'flags', '[]'::jsonb))),
          coalesce(p_state -> 'lines', '[]'::jsonb), coalesce(p_state -> 'tabMarks', '{}'::jsonb),
          p_state ->> 'ruleVersion', p_rev, now())
  on conflict (case_id) do update set
    holder = excluded.holder, why = excluded.why, step = excluded.step, step_since = excluded.step_since,
    stagnant_after = excluded.stagnant_after, next_change_at = excluded.next_change_at, flags = excluded.flags,
    lines = excluded.lines, tab_marks = excluded.tab_marks, rule_version = excluded.rule_version,
    computed_rev = excluded.computed_rev, computed_at = excluded.computed_at
  where s.computed_rev <= excluded.computed_rev
    and (s.holder, s.why, s.step, s.step_since, s.stagnant_after, s.next_change_at, s.flags, s.lines, s.tab_marks,
         s.rule_version, s.computed_rev)
        is distinct from
        (excluded.holder, excluded.why, excluded.step, excluded.step_since, excluded.stagnant_after,
         excluded.next_change_at, excluded.flags, excluded.lines, excluded.tab_marks, excluded.rule_version,
         excluded.computed_rev);
  get diagnostics v_written = row_count;
  return v_written > 0;
end
$$;
