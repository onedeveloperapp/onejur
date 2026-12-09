-- A person of the firm reserves the upload of a file (parity CA-055): the purpose must be one people send, the name
-- one a screen can show, the declared size within the purpose's limit and the declared type one it takes (or none the
-- browser knew: the bytes decide when they are measured). Never in a support visit. The app then signs the upload
-- address for the returned path; the reservation outlives that address (file_reservation_minutes), and its expiry is
-- enqueued with it, so a reservation never finished is forgotten with whatever bytes reached it.
create or replace function api.file_reserve(p_purpose text, p_name text, p_mime text, p_bytes bigint)
returns table (file_id uuid, bucket text, path text, reserved_until timestamptz)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_org uuid := private.firm();
  v_rule ref.file_purposes;
  v_name text := btrim(coalesce(p_name, ''));
  v_mime text := lower(btrim(coalesce(p_mime, '')));
  v_id uuid := gen_random_uuid();
  v_until timestamptz;
  v_path text;
begin
  if auth.uid() is null then
    raise exception 'no_session' using errcode = '42501';
  end if;
  if v_org is null then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  if not private.aal_ok() then
    raise exception 'factor_due' using errcode = '42501';
  end if;
  select * into v_rule from ref.file_purposes r where r.purpose = p_purpose;
  if not found then
    raise exception 'purpose_unknown' using errcode = '22023';
  end if;
  if not v_rule.people then
    raise exception 'purpose_not_allowed' using errcode = '42501';
  end if;
  if char_length(v_name) not between 1 and 200 or v_name ~ '[[:cntrl:]]' then
    raise exception 'name_invalid' using errcode = '22023';
  end if;
  -- A type the browser did not know is no refusal: the bytes say what the file is.
  if v_mime in ('', 'application/octet-stream') then
    v_mime := 'application/octet-stream';
  elsif not v_mime = any (v_rule.mimes) then
    raise exception 'type_not_allowed' using errcode = '22023';
  end if;
  if p_bytes is null or p_bytes <= 0 then
    raise exception 'size_invalid' using errcode = '22023';
  end if;
  if p_bytes > v_rule.max_bytes then
    raise exception 'too_large' using errcode = '22023';
  end if;

  v_until := now() + make_interval(mins => coalesce(((select private.knobs()) ->> 'file_reservation_minutes')::int, 125));
  v_path := 'org/' || v_org::text || '/' || v_rule.purpose || '/' || v_id::text;
  insert into docs.files (id, org_id, bucket, path, purpose, name, mime, bytes, uploaded_by, state, reserved_until)
  values (v_id, v_org, 'firm-files', v_path, v_rule.purpose, v_name, v_mime, p_bytes, auth.uid(), 'reserved', v_until);
  perform private.record_audit('docs.file_reserved', v_org, 'file', v_id::text,
    jsonb_build_object('purpose', v_rule.purpose, 'mime', v_mime, 'bytes', p_bytes));
  perform private.enqueue('docs.expire_reservation', v_id::text, v_org, '{}'::jsonb, v_until);
  return query select v_id, 'firm-files'::text, v_path, v_until;
end
$$;
