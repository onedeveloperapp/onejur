-- Who manages the selection reserves the upload of a résumé a person sent the firm by hand (parity TR-070): a PDF or
-- a Word document within the purpose hiring's limits, never by the generic reservation (people false). The app signs
-- the upload address for the returned path and the person's browser says when the bytes arrived (api.file_finish);
-- a reservation never finished is forgotten, and a résumé no candidate names within a day is taken back.
create or replace function api.hiring_file_reserve(p_name text, p_mime text, p_bytes bigint)
returns table (file_id uuid, bucket text, path text, reserved_until timestamptz)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.hiring_guard();
  r ref.file_purposes;
  v_name text := btrim(coalesce(p_name, ''));
  v_mime text := lower(btrim(coalesce(p_mime, '')));
  v_id uuid := gen_random_uuid();
  v_until timestamptz;
  v_path text;
begin
  select * into r from ref.file_purposes x where x.purpose = 'hiring';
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
  v_path := 'org/' || firm::text || '/hiring/' || v_id::text;
  insert into docs.files (id, org_id, bucket, path, purpose, name, mime, bytes, uploaded_by, state, reserved_until)
  values (v_id, firm, 'firm-files', v_path, 'hiring', v_name, v_mime, p_bytes, auth.uid(), 'reserved', v_until);
  perform private.record_audit('docs.file_reserved', firm, 'file', v_id::text,
    jsonb_build_object('purpose', 'hiring', 'mime', v_mime, 'bytes', p_bytes));
  perform private.enqueue('docs.expire_reservation', v_id::text, firm, '{}'::jsonb, v_until);
  return query select v_id, 'firm-files'::text, v_path, v_until;
end
$$;
