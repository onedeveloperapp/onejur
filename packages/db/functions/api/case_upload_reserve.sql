-- A person of the firm sends a document the case asks of its client, one they already have in hand (the user,
-- 2026-12-17: who opens the case need not ask the client again for what is on their desk; the skill's rule of what a
-- person adds joining the record): for a need of a case of their firm not yet accepted, at aal2, never in a support
-- visit. The type and the size are the purpose's (case_document), as on the client's link; a document row of the firm
-- waits for the bytes (sending). The app signs the upload address for the returned path; a reservation never finished
-- is forgotten with its document.
create or replace function api.case_upload_reserve(p_need uuid, p_name text, p_mime text, p_bytes bigint)
returns table (file_id uuid, document_id uuid, bucket text, path text, reserved_until timestamptz)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  n cases.needs;
  c cases.cases;
  r ref.file_purposes;
  v_name text := btrim(coalesce(p_name, ''));
  v_mime text := lower(btrim(coalesce(p_mime, '')));
  v_file uuid := gen_random_uuid();
  v_doc uuid;
  v_until timestamptz;
  v_path text;
begin
  select * into n from cases.needs x where x.id = p_need and x.org_id = private.firm();
  if not found then
    raise exception 'need_not_found' using errcode = 'P0002';
  end if;
  c := private.account_case_writer(n.case_id);
  select * into n from cases.needs x where x.id = p_need for update;
  if n.state = 'accepted' then
    raise exception 'need_done' using errcode = '22023';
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
  v_path := 'org/' || c.org_id::text || '/case_document/' || v_file::text;
  insert into docs.files (id, org_id, bucket, path, purpose, name, mime, bytes, uploaded_by, state, reserved_until)
  values (v_file, c.org_id, 'firm-files', v_path, 'case_document', v_name, v_mime, p_bytes, auth.uid(), 'reserved',
          v_until);
  insert into docs.case_documents (org_id, case_id, party_id, need_id, kind, file_id, source, state, created_by)
  values (c.org_id, c.id, n.party_id, n.id, n.kind, v_file, 'firm', 'sending', auth.uid())
  returning id into v_doc;
  perform private.need_sync(n.id);
  perform private.enqueue('docs.expire_reservation', v_file::text, c.org_id, '{}'::jsonb, v_until);
  return query select v_file, v_doc, 'firm-files'::text, v_path, v_until;
end
$$;
