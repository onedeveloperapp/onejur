-- The place of the ZIP of a version of a firm's site (parity MK-060; site.build), reserved before its bytes are
-- written, as the arts are: a file of the purpose site_build, of the firm, whose reservation is forgotten with
-- whatever bytes reached it if the build never ends (docs.expire_reservation). Only while the version is still owed.
create or replace function worker.site_build_file_reserve(p_org uuid, p_version int, p_bytes bigint)
returns table (file_id uuid, path text)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  r ref.file_purposes;
  v_id uuid := gen_random_uuid();
  v_path text;
  v_until timestamptz := now() + interval '30 minutes';
begin
  if not exists (select 1 from site.sites s where s.org_id = p_org and s.publish_asked_version = p_version
                 and s.published_version < p_version and s.taken_down_at is null) then
    return;
  end if;
  select * into r from ref.file_purposes x where x.purpose = 'site_build';
  if p_bytes is null or p_bytes <= 0 or p_bytes > r.max_bytes then
    raise exception 'file_invalid' using errcode = '22023';
  end if;
  v_path := 'org/' || p_org::text || '/site_build/' || v_id::text;
  insert into docs.files (id, org_id, bucket, path, purpose, name, mime, bytes, state, reserved_until)
  values (v_id, p_org, 'firm-files', v_path, 'site_build', 'site-v' || p_version || '.zip', 'application/zip',
          p_bytes, 'reserved', v_until);
  perform private.enqueue('docs.expire_reservation', v_id::text, p_org, '{}'::jsonb, v_until);
  return query select v_id, v_path;
end
$$;
