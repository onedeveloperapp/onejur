-- The vacancy's public page reserves the upload of a résumé (parity TR-068): a PDF or a Word document within the
-- purpose hiring's limits, for an open vacancy, at most hiring.applications_hour (60) a firm an hour from the public
-- pages. The app signs the upload address; a reservation never used is forgotten, and a résumé no candidacy names
-- within a day is taken back (docs.take_back_upload). Called by the app's server role, never a session.
create or replace function api.vacancy_apply_reserve(p_token text, p_name text, p_mime text, p_bytes bigint)
returns table (file_id uuid, bucket text, path text, reserved_until timestamptz)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v work.vacancies := private.vacancy_link_open(p_token);
  r ref.file_purposes;
  v_name text := btrim(coalesce(p_name, ''));
  v_mime text := lower(btrim(coalesce(p_mime, '')));
  v_id uuid := gen_random_uuid();
  v_until timestamptz;
  v_path text;
begin
  select * into r from ref.file_purposes x where x.purpose = 'hiring';
  if (select count(*) from docs.files f
      where f.org_id = v.org_id and f.purpose = 'hiring' and f.uploaded_by is null
        and f.created_at > now() - interval '1 hour')
     >= coalesce(((select private.knobs()) -> 'hiring' ->> 'applications_hour')::int, 60) then
    raise exception 'too_many' using errcode = '22023';
  end if;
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
  v_path := 'org/' || v.org_id::text || '/hiring/' || v_id::text;
  insert into docs.files (id, org_id, bucket, path, purpose, name, mime, bytes, uploaded_by, state, reserved_until)
  values (v_id, v.org_id, 'firm-files', v_path, 'hiring', v_name, v_mime, p_bytes, null, 'reserved', v_until);
  perform private.enqueue('docs.expire_reservation', v_id::text, v.org_id, '{}'::jsonb, v_until);
  return query select v_id, 'firm-files'::text, v_path, v_until;
end
$$;
