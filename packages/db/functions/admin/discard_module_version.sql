-- The operator discards a draft of a module (parity IA-031). At aal2, audited. Returns the number discarded.
create or replace function admin.discard_module_version(p_version uuid)
returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v ref.module_versions;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  select * into v from ref.module_versions x where x.id = p_version for update;
  if v.id is null or v.status <> 'draft' then
    raise exception 'not_a_draft' using errcode = '55000';
  end if;
  delete from ref.module_versions where id = v.id;
  perform private.record_audit('admin.module_version_discarded', null, 'module_version', v.id::text,
    jsonb_build_object('module', v.module_key, 'version', v.version));
  return v.version;
end
$$;
