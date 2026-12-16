-- The operator turns a firm's simulators on, or off (the user, 2026-12-16), with a note of 8 to 500 characters, at
-- aal2. On, each stand-in the environment offers takes its vendor's place for the firm outside production; off, the
-- firm's work reaches the real vendors, as in production. The switch lives once, on the firm (core.firms
-- .stand_ins_since). What was read where the firm stood is not what the other side holds, so each registration of the
-- firm's people at the bar is read again from the first days on its next capture, and each filed lawsuit's course is
-- due now. Returns changed or unchanged.
create or replace function admin.set_firm_stand_ins(p_firm uuid, p_on boolean, p_note text)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  note text := btrim(coalesce(p_note, ''));
  standing boolean;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  if p_on is null then
    raise exception 'invalid' using errcode = '22023';
  end if;
  if char_length(note) not between 8 and 500 then
    raise exception 'note_invalid' using errcode = '22023';
  end if;
  select f.stand_ins_since is not null into standing from core.firms f where f.id = p_firm for update;
  if standing is null then
    raise exception 'firm_not_found' using errcode = 'P0002';
  end if;
  if p_on = standing then
    return 'unchanged';
  end if;
  update core.firms f set stand_ins_since = case when p_on then now() end where f.id = p_firm;
  perform private.stand_ins_switched(p_firm);
  perform private.record_audit(
    case when p_on then 'admin.firm_stand_ins_on' else 'admin.firm_stand_ins_off' end,
    p_firm, 'firm', p_firm::text, jsonb_build_object('note', note));
  return 'changed';
end
$$;
