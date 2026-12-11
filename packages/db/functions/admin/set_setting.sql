-- The operator changes one number or text of the platform's configuration (parity OP-025; rule 4): a key the platform
-- already has, with a value of the same shape (the form's own catalog says its range), audited with the value before.
-- The prices of the AI have their own command (admin.set_ai_price). Returns changed or unchanged.
create or replace function admin.set_setting(p_key text, p_value jsonb) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_old jsonb;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  select s.value into v_old from ref.settings s where s.key = p_key for update;
  if v_old is null or p_key in ('ai_prices', 'ai_usd_brl') then
    raise exception 'setting_unknown' using errcode = 'P0002';
  end if;
  if p_value is null or jsonb_typeof(p_value) <> jsonb_typeof(v_old) or octet_length(p_value::text) > 2000 then
    raise exception 'setting_invalid' using errcode = '22023';
  end if;
  if v_old = p_value then
    return 'unchanged';
  end if;
  update ref.settings s set value = p_value, updated_by = auth.uid(), updated_at = now() where s.key = p_key;
  perform private.record_audit('admin.setting_saved', null, 'setting', p_key,
    jsonb_build_object('before', v_old, 'after', p_value));
  return 'changed';
end
$$;
