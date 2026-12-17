-- A sócio or an advogado reserves the upload of a petition they wrote themselves (the user, 2026-12-17: a case so
-- specific that no model fits): for a planned lawsuit of their firm, at aal2, never in a support visit, and never while
-- a filing of it is under way at the court. A PDF or a Word document within the purpose's size (petition_source). The
-- app signs the upload address for the returned path; nothing of the piece changes until the bytes arrive
-- (api.piece_send_finish), and a reservation never finished is forgotten.
create or replace function api.piece_send_reserve(p_lawsuit uuid, p_name text, p_mime text, p_bytes bigint)
returns table (file_id uuid, bucket text, path text, reserved_until timestamptz)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.piece_writer();
  l lawsuits.lawsuits;
  r ref.file_purposes;
  v_name text := btrim(coalesce(p_name, ''));
  v_mime text := lower(btrim(coalesce(p_mime, '')));
  v_file uuid := gen_random_uuid();
  v_until timestamptz;
  v_path text;
begin
  select * into l from lawsuits.lawsuits x where x.id = p_lawsuit and x.org_id = firm;
  if not found then
    raise exception 'lawsuit_not_found' using errcode = 'P0002';
  end if;
  if l.status <> 'planned' then
    raise exception 'lawsuit_not_planned' using errcode = '22023';
  end if;
  if exists (select 1 from filing.submissions s where s.lawsuit_id = l.id
             and s.state in ('reserved', 'sending', 'unknown', 'filed')) then
    raise exception 'piece_filing' using errcode = '22023';
  end if;
  select * into r from ref.file_purposes x where x.purpose = 'petition_source';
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
  v_path := 'org/' || firm::text || '/petition_source/' || v_file::text;
  insert into docs.files (id, org_id, bucket, path, purpose, name, mime, bytes, uploaded_by, state, reserved_until)
  values (v_file, firm, 'firm-files', v_path, 'petition_source', v_name, v_mime, p_bytes, auth.uid(), 'reserved',
          v_until);
  perform private.enqueue('docs.expire_reservation', v_file::text, firm, '{}'::jsonb, v_until);
  return query select v_file, 'firm-files'::text, v_path, v_until;
end
$$;
