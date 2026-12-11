-- The operator withdraws a published version for a defect, with the reason (parity IA-030, IA-031): its cases read
-- the latest published from then on. The last published version of a module is never withdrawn, since its cases
-- would have none to read. At aal2, audited. Returns the number withdrawn.
create or replace function admin.withdraw_module_version(p_version uuid, p_reason text)
returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  reason text := btrim(coalesce(p_reason, ''));
  v ref.module_versions;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  if char_length(reason) not between 3 and 1000 then
    raise exception 'reason_invalid' using errcode = '22023';
  end if;
  select * into v from ref.module_versions x where x.id = p_version;
  if v.id is null then
    raise exception 'version_unknown' using errcode = 'P0002';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('module_version:' || v.module_key, 0));
  select * into v from ref.module_versions x where x.id = p_version for update;
  if v.status <> 'published' then
    raise exception 'not_published' using errcode = '55000';
  end if;
  if not exists (select 1 from ref.module_versions o
                 where o.module_key = v.module_key and o.status = 'published' and o.id <> v.id) then
    raise exception 'last_published' using errcode = '55000';
  end if;
  update ref.module_versions
  set status = 'withdrawn', withdrawn_at = now(), withdrawn_by = auth.uid(), withdraw_reason = reason
  where id = v.id;
  perform private.record_audit('admin.module_version_withdrawn', null, 'module_version', v.id::text,
    jsonb_build_object('module', v.module_key, 'version', v.version, 'reason', reason));
  return v.version;
end
$$;
