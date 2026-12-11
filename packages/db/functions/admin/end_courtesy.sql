-- The operator ends a firm's courtesy (parity ID-056), with a note of 8 to 500 characters: the firm goes back to what
-- governs it without it (its subscription, else the floor plan), written again at once. Returns ended or unchanged.
create or replace function admin.end_courtesy(p_firm uuid, p_note text)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  note text := btrim(coalesce(p_note, ''));
  old billing.courtesies;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  if char_length(note) not between 8 and 500 then
    raise exception 'note_invalid' using errcode = '22023';
  end if;
  perform 1 from core.firm_entitlements e where e.org_id = p_firm for update;
  if not found then
    raise exception 'firm_not_found' using errcode = 'P0002';
  end if;
  delete from billing.courtesies c where c.org_id = p_firm returning * into old;
  if old.org_id is null then
    return 'unchanged';
  end if;
  perform private.billing_settle(p_firm);
  perform private.record_audit('admin.courtesy_ended', p_firm, 'firm', p_firm::text,
    jsonb_build_object('plan', old.plan_key, 'until', old.until, 'note', note));
  return 'ended';
end
$$;
