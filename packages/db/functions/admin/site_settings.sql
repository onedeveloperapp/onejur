-- What the operator writes of the site (parity SP-012, SP-013, SP-031): the company that runs OneJur (D9; hidden in
-- the footer while empty) and the site's main action (D5: the contact until there is a price), at aal2.
create or replace function admin.site_settings() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'company', coalesce((select s.value from ref.settings s where s.key = 'site_company'), '{}'::jsonb),
    'stage', coalesce((select s.value #>> '{}' from ref.settings s where s.key = 'site_stage'), 'contact'),
    'updated_at', (select max(s.updated_at) from ref.settings s where s.key in ('site_company', 'site_stage')));
end
$$;
