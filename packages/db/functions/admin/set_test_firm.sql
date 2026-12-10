-- The operator marks a firm as a test firm, or takes the mark away (parity OP-011; D44), with a note of 8 to 500
-- characters, at aal2. The mark lives once, in core.firm_entitlements (test_since); what was a test stays a test when
-- it is taken away. The link to the test tools and the test court come with F6. Returns changed or unchanged.
create or replace function admin.set_test_firm(p_firm uuid, p_on boolean, p_note text)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  note text := btrim(coalesce(p_note, ''));
  marked boolean;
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
  select e.test_since is not null into marked from core.firm_entitlements e where e.org_id = p_firm for update;
  if marked is null then
    raise exception 'firm_not_found' using errcode = 'P0002';
  end if;
  if p_on = marked then
    return 'unchanged';
  end if;
  update core.firm_entitlements e
  set test_since = case when p_on then now() end, updated_at = now()
  where e.org_id = p_firm;
  perform private.record_audit(
    case when p_on then 'admin.test_firm_marked' else 'admin.test_firm_unmarked' end,
    p_firm, 'firm', p_firm::text, jsonb_build_object('note', note));
  return 'changed';
end
$$;
