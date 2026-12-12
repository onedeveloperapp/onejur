-- The audio of an account reserved (parity CA-030, CA-073): a file of purpose account_audio and its account, of the
-- case, the person and the link it came by, waiting for its bytes; forgotten with its reservation when they never
-- come. The type and the size are the purpose's. Returns the file, the account and where the bytes go.
create or replace function private.account_reserve(
  p_org uuid, p_case uuid, p_party uuid, p_link uuid, p_source text, p_by uuid, p_name text, p_mime text, p_bytes bigint
) returns table (file_id uuid, account_id uuid, bucket text, path text, reserved_until timestamptz)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  r ref.file_purposes;
  v_name text := btrim(coalesce(p_name, ''));
  v_mime text := lower(btrim(coalesce(p_mime, '')));
  v_file uuid := gen_random_uuid();
  v_account uuid;
  v_until timestamptz;
  v_path text;
begin
  if (select count(*) from cases.accounts x where x.case_id = p_case)
     >= coalesce(((select private.knobs()) ->> 'accounts_max')::int, 20) then
    raise exception 'too_many_accounts' using errcode = '22023';
  end if;
  select * into r from ref.file_purposes x where x.purpose = 'account_audio';
  if char_length(v_name) not between 1 and 200 or v_name ~ '[[:cntrl:]]' then
    raise exception 'name_invalid' using errcode = '22023';
  end if;
  if v_mime in ('', 'application/octet-stream') then
    v_mime := 'application/octet-stream';
  elsif not v_mime = any (r.mimes) then
    raise exception 'type_not_allowed' using errcode = '22023';
  end if;
  if p_bytes is null or p_bytes <= 0 then
    raise exception 'size_invalid' using errcode = '22023';
  end if;
  if p_bytes > r.max_bytes then
    raise exception 'too_large' using errcode = '22023';
  end if;
  v_until := now() + make_interval(mins => coalesce(((select private.knobs()) ->> 'file_reservation_minutes')::int, 125));
  v_path := 'org/' || p_org::text || '/account_audio/' || v_file::text;
  insert into docs.files (id, org_id, bucket, path, purpose, name, mime, bytes, uploaded_by, state, reserved_until)
  values (v_file, p_org, 'firm-files', v_path, 'account_audio', v_name, v_mime, p_bytes, p_by, 'reserved', v_until);
  insert into cases.accounts (org_id, case_id, party_id, link_id, source, kind, file_id, state, created_by)
  values (p_org, p_case, p_party, p_link, p_source, 'audio', v_file, 'sending', p_by)
  returning id into v_account;
  perform private.enqueue('docs.expire_reservation', v_file::text, p_org, '{}'::jsonb, v_until);
  return query select v_file, v_account, 'firm-files'::text, v_path, v_until;
end
$$;
