-- The operator publishes a draft (parity IA-025, IA-031): every case of the module opened from then on is opened
-- under it, and the work of the module with no case reads it. At aal2, audited. Returns the number published.
create or replace function admin.publish_module_version(p_version uuid)
returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v ref.module_versions;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  select * into v from ref.module_versions x where x.id = p_version;
  if v.id is null then
    raise exception 'version_unknown' using errcode = 'P0002';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('module_version:' || v.module_key, 0));
  select * into v from ref.module_versions x where x.id = p_version for update;
  if v.status <> 'draft' then
    raise exception 'not_a_draft' using errcode = '55000';
  end if;
  update ref.module_versions set status = 'published', published_at = now(), published_by = auth.uid()
  where id = v.id;
  perform private.record_audit('admin.module_version_published', null, 'module_version', v.id::text,
    jsonb_build_object('module', v.module_key, 'version', v.version));
  return v.version;
end
$$;
