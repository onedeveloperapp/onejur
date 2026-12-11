-- The operator holds a decision for every firm when its measure falls, or releases it (parity IA-020): while held, a
-- person decides it in every firm, whatever the firm chose, which stays kept for when it is released. With a reason
-- of 8 to 500 characters, at aal2; a firm reads that it is held, never the reason. Returns changed or unchanged.
create or replace function admin.autonomy_hold(p_decision text, p_hold boolean, p_note text)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  note text := btrim(coalesce(p_note, ''));
  d ai.autonomy_decisions;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  if p_hold is null then
    raise exception 'invalid' using errcode = '22023';
  end if;
  if char_length(note) not between 8 and 500 then
    raise exception 'note_invalid' using errcode = '22023';
  end if;
  select * into d from ai.autonomy_decisions x where x.key = p_decision for update;
  if d.key is null then
    raise exception 'decision_unknown' using errcode = 'P0002';
  end if;
  if d.held = p_hold then
    return 'unchanged';
  end if;
  update ai.autonomy_decisions
  set held = p_hold,
      held_note = case when p_hold then note end,
      held_at = case when p_hold then now() end,
      held_by = case when p_hold then auth.uid() end
  where key = d.key;
  perform private.record_audit(case when p_hold then 'admin.autonomy_held' else 'admin.autonomy_released' end,
    null, 'decision', d.key, jsonb_build_object('note', note));
  return 'changed';
end
$$;
