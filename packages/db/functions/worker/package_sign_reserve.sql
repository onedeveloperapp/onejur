-- The place of a file's attached signature (.p7s), reserved before its bytes are written (parity TB-076): a file of the
-- purpose filing_signed, forgotten if the signing never finishes. Only while the package is built and still has files
-- to sign.
create or replace function worker.package_sign_reserve(p_package uuid, p_bytes bigint, p_name text)
returns table (file_id uuid, path text)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  k filing.packages;
  v_id uuid := gen_random_uuid();
  v_path text;
  v_until timestamptz := now() + interval '30 minutes';
begin
  select * into k from filing.packages x where x.id = p_package and x.status = 'built';
  if not found or not private.package_needs_signing(k.id) then
    return;
  end if;
  if p_bytes is null or p_bytes <= 0
     or p_bytes > (select r.max_bytes from ref.file_purposes r where r.purpose = 'filing_signed') then
    raise exception 'size_invalid' using errcode = '22023';
  end if;
  v_path := 'org/' || k.org_id::text || '/filing_signed/' || v_id::text;
  insert into docs.files (id, org_id, bucket, path, purpose, name, mime, bytes, state, reserved_until)
  values (v_id, k.org_id, 'firm-files', v_path, 'filing_signed', left(p_name, 120), 'application/pkcs7-mime', p_bytes,
    'reserved', v_until);
  perform private.enqueue('docs.expire_reservation', v_id::text, k.org_id, '{}'::jsonb, v_until);
  return query select v_id, v_path;
end
$$;
