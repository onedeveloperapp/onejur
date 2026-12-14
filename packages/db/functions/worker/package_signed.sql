-- The files of a package signed with a lawyer's cloud signature (parity TB-076): each file's .p7s kept beside it, with
-- who signed and the certificate's serial; or why it could not be signed (the PSC refused, the authorization ended),
-- which the lawyer sees on the case. Then the rule reads what holds the package again. Returns the outcome.
create or replace function worker.package_signed(p_package uuid, p_items jsonb, p_signer uuid, p_failure text)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  k filing.packages;
  v_count int;
begin
  select * into k from filing.packages x where x.id = p_package and x.status = 'built' for update;
  if not found then
    return 'not_due';
  end if;
  if p_failure is not null then
    update filing.packages
    set sign_failed_at = now(),
        sign_failure = case when p_failure ~ '^[a-z_]{2,40}$' then p_failure else 'sign_failed' end, updated_at = now()
    where id = k.id;
    perform private.record_event('case', k.case_id::text, k.org_id, 'case.package_sign_failed',
      jsonb_build_object('code', case when p_failure ~ '^[a-z_]{2,40}$' then p_failure else 'sign_failed' end));
    perform private.enqueue('filing.package_check', k.id::text, k.org_id);
    return 'failed';
  end if;
  update filing.package_items i
  set signed_file_id = (x ->> 'file_id')::uuid, signed_serial = left(x ->> 'serial', 80), signed_by = p_signer,
      signed_at = now()
  from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) x
  where i.package_id = k.id and i.position = (x ->> 'position')::smallint and i.signed_file_id is null
    and exists (select 1 from docs.files f where f.id = (x ->> 'file_id')::uuid and f.org_id = k.org_id
                and f.state = 'stored');
  get diagnostics v_count = row_count;
  update filing.packages set sign_failed_at = null, sign_failure = null, updated_at = now() where id = k.id;
  if v_count > 0 then
    perform private.record_work('filing.package_signed', k.org_id, k.case_id, 'package', k.id::text);
    perform private.record_event('case', k.case_id::text, k.org_id, 'case.package_signed',
      jsonb_build_object('files', v_count));
  end if;
  perform private.package_sign_line(k.id);
  perform private.enqueue('filing.package_check', k.id::text, k.org_id);
  return 'signed';
end
$$;
