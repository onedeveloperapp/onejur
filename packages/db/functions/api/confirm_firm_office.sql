-- Who manages the firm account saw what OneJur read of the firm in its papers and says it is right (parity ID-023): the
-- mark "Lido pelo OneJur" and the line core.office_confirm leave. Never in a support visit; on the record. Returns
-- confirmed or unchanged.
create or replace function api.confirm_firm_office() returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_firm uuid := private.firm();
  v_role core.firm_role := private.firm_role();
  v_fields jsonb;
begin
  if auth.uid() is null or v_firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'in_visit' using errcode = '42501';
  end if;
  if v_role is null or v_role not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select p.read -> 'fields' into v_fields from core.firm_profile p where p.org_id = v_firm for update;
  if v_fields is null then
    return 'unchanged';
  end if;
  update core.firm_profile set read = null, updated_at = now() where org_id = v_firm;
  perform private.attention_close('core.office_confirm', v_firm, 'firm_office', v_firm::text);
  perform private.record_audit('core.firm_office_confirmed', v_firm, 'firm', v_firm::text,
    jsonb_build_object('fields', v_fields));
  return 'confirmed';
end
$$;
