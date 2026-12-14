-- The operator asks the X-ray of an OAB registration (parity TB-035): read by the worker, counts only. Returns its id.
create or replace function admin.xray_ask(p_uf text, p_number text, p_days int) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  begin
    insert into ops.djen_xrays (uf, number, days, asked_by)
    values (upper(btrim(coalesce(p_uf, ''))), upper(regexp_replace(coalesce(p_number, ''), '[^0-9A-Za-z]', '', 'g')),
      p_days, auth.uid())
    returning id into v_id;
  exception when check_violation then
    raise exception 'xray_invalid' using errcode = '22023';
  end;
  perform private.enqueue('lawsuits.djen_xray', v_id::text, null);
  perform private.record_audit('admin.xray_asked', null, 'xray', v_id::text, jsonb_build_object('days', p_days));
  return v_id;
end
$$;
