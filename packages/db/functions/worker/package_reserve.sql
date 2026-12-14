-- The place of one file of a filing package, reserved before its bytes are written (parity TB-072): a file of the
-- purpose filing_package, forgotten if the build never finishes. Only while the package is being built.
create or replace function worker.package_reserve(p_package uuid, p_bytes bigint, p_name text)
returns table (file_id uuid, path text)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  k filing.packages;
  v_id uuid := gen_random_uuid();
  v_path text;
  v_until timestamptz := now() + interval '30 minutes';
begin
  select * into k from filing.packages x where x.id = p_package and x.status = 'building';
  if not found then
    return;
  end if;
  if p_bytes is null or p_bytes <= 0
     or p_bytes > (select r.max_bytes from ref.file_purposes r where r.purpose = 'filing_package') then
    raise exception 'size_invalid' using errcode = '22023';
  end if;
  v_path := 'org/' || k.org_id::text || '/filing/' || v_id::text;
  insert into docs.files (id, org_id, bucket, path, purpose, name, mime, bytes, state, reserved_until)
  values (v_id, k.org_id, 'firm-files', v_path, 'filing_package', left(p_name, 120), 'application/pdf', p_bytes,
    'reserved', v_until);
  perform private.enqueue('docs.expire_reservation', v_id::text, k.org_id, '{}'::jsonb, v_until);
  return query select v_id, v_path;
end
$$;
