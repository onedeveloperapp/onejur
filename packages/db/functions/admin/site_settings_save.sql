-- The operator saves the company that runs OneJur and the site's main action (parity SP-012, SP-013, SP-031): the CNPJ
-- checked by its digits in the command before this; empty fields hide the footer's line. On the record with what
-- changed. Returns changed or unchanged.
create or replace function admin.site_settings_save(p_name text, p_cnpj text, p_city text, p_stage text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_company jsonb := jsonb_build_object('name', left(btrim(coalesce(p_name, '')), 160),
                                        'cnpj', regexp_replace(coalesce(p_cnpj, ''), '[^0-9]', '', 'g'),
                                        'city', left(btrim(coalesce(p_city, '')), 80));
  v_old jsonb;
  v_old_stage text;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  if p_stage not in ('contact', 'signup') or (v_company ->> 'cnpj' <> '' and char_length(v_company ->> 'cnpj') <> 14) then
    raise exception 'site_invalid' using errcode = '22023';
  end if;
  select s.value into v_old from ref.settings s where s.key = 'site_company' for update;
  select s.value #>> '{}' into v_old_stage from ref.settings s where s.key = 'site_stage' for update;
  if v_old = v_company and v_old_stage = p_stage then
    return 'unchanged';
  end if;
  update ref.settings set value = v_company, updated_by = auth.uid(), updated_at = now() where key = 'site_company';
  update ref.settings set value = to_jsonb(p_stage), updated_by = auth.uid(), updated_at = now() where key = 'site_stage';
  perform private.record_audit('admin.site_saved', null, 'setting', 'site',
    jsonb_build_object('company', v_old is distinct from v_company, 'stage', p_stage));
  return 'changed';
end
$$;
