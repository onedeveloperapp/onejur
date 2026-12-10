-- The operator gives a firm the module it contracted, or takes it away (parity OP-010; D8), with a note of 8 to 500
-- characters, at aal2. One "em breve" is given to no one. Taken away, the firm keeps what it did with the module and
-- stops seeing it. core.firm_modules and core.firm_entitlements.modules are written in this one transaction; their
-- marks move the firm's open screens. On the record with the module and the note. Returns changed or unchanged.
create or replace function admin.set_firm_module(p_firm uuid, p_module text, p_on boolean, p_note text)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  note text := btrim(coalesce(p_note, ''));
  module_state text;
  had boolean;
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
  perform 1 from core.firm_entitlements e where e.org_id = p_firm for update;
  if not found then
    raise exception 'firm_not_found' using errcode = 'P0002';
  end if;
  select m.state into module_state from ref.modules m where m.key = p_module;
  if module_state is null then
    raise exception 'module_not_found' using errcode = 'P0002';
  end if;
  had := exists (select 1 from core.firm_modules fm where fm.org_id = p_firm and fm.module_key = p_module);
  if p_on = had then
    return 'unchanged';
  end if;
  if p_on then
    if module_state <> 'available' then
      raise exception 'module_coming_soon' using errcode = '22023';
    end if;
    insert into core.firm_modules (org_id, module_key, given_by) values (p_firm, p_module, auth.uid());
  else
    delete from core.firm_modules fm where fm.org_id = p_firm and fm.module_key = p_module;
  end if;
  update core.firm_entitlements e
  set modules = coalesce(
        (select array_agg(fm.module_key order by fm.module_key) from core.firm_modules fm where fm.org_id = p_firm),
        '{}'),
      updated_at = now()
  where e.org_id = p_firm;
  perform private.record_audit(
    case when p_on then 'admin.module_given' else 'admin.module_taken' end,
    p_firm, 'module', p_module, jsonb_build_object('note', note));
  return 'changed';
end
$$;
