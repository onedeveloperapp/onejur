-- The client reserves the upload of a document the case asks of them (parity CA-071; docs/PLANO.md 4.3): by the
-- link's token, for a need of their own or of the case, not yet accepted. The type and the size are the purpose's
-- (case_document), the link takes at most link_files_max files, and a document row waits for the bytes (sending). The
-- app signs the upload address for the returned path; a reservation never finished is forgotten with its document.
-- Called by the app's server role, never by a session.
drop function if exists api.link_upload_reserve(text, uuid, text, text, bigint);
create or replace function api.link_upload_reserve(p_token text, p_need uuid, p_name text, p_mime text, p_bytes bigint)
returns table (file_id uuid, document_id uuid, bucket text, path text, reserved_until timestamptz)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s cases.client_link_state := private.client_link_open(p_token);
  n cases.needs;
  r ref.file_purposes;
  v_name text := btrim(coalesce(p_name, ''));
  v_mime text := lower(btrim(coalesce(p_mime, '')));
  v_file uuid := gen_random_uuid();
  v_doc uuid;
  v_until timestamptz;
  v_path text;
begin
  select * into n from cases.needs x
  where x.id = p_need and x.case_id = s.case_id and (x.party_id = s.party_id or x.party_id is null)
  for update;
  if not found then
    raise exception 'need_not_found' using errcode = 'P0002';
  end if;
  if n.state = 'accepted' then
    raise exception 'need_done' using errcode = '22023';
  end if;
  if (select count(*) from docs.case_documents d where d.link_id = s.id)
     >= coalesce(((select private.knobs()) ->> 'link_files_max')::int, 60) then
    raise exception 'too_many_files' using errcode = '22023';
  end if;
  select * into r from ref.file_purposes x where x.purpose = 'case_document';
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
  v_path := 'org/' || s.org_id::text || '/case_document/' || v_file::text;
  insert into docs.files (id, org_id, bucket, path, purpose, name, mime, bytes, uploaded_by, state, reserved_until)
  values (v_file, s.org_id, 'firm-files', v_path, 'case_document', v_name, v_mime, p_bytes, null, 'reserved', v_until);
  insert into docs.case_documents (org_id, case_id, party_id, need_id, kind, file_id, source, link_id, state)
  values (s.org_id, s.case_id, n.party_id, n.id, n.kind, v_file, 'client', s.id, 'sending')
  returning id into v_doc;
  perform private.need_sync(n.id);
  perform private.enqueue('docs.expire_reservation', v_file::text, s.org_id, '{}'::jsonb, v_until);
  return query select v_file, v_doc, 'firm-files'::text, v_path, v_until;
end
$$;
