-- The copy of a résumé the person sent in the WhatsApp conversation (parity TR-072; work.resume_from_conversation): while
-- the candidate still has none and the conversation's file is a kept PDF or Word document within a résumé's limits, a
-- file of the purpose hiring is reserved for the bytes, and the job answers where the original is, its hash and where
-- the copy goes. Null when nothing is due. The reservation expires by itself if the copy never ends. Only the worker.
create or replace function worker.resume_copy_reserve(p_candidate uuid, p_source uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c work.candidates;
  s docs.files;
  r ref.file_purposes;
  v_id uuid := gen_random_uuid();
  v_path text;
  v_until timestamptz;
begin
  select * into c from work.candidates x where x.id = p_candidate for update;
  if not found or c.resume_file_id is not null or c.vacancy_id is null
     or not exists (select 1 from work.vacancies v where v.id = c.vacancy_id and v.status = 'open') then
    return null;
  end if;
  select * into s from docs.files x where x.id = p_source and x.org_id = c.org_id;
  select * into r from ref.file_purposes x where x.purpose = 'hiring';
  if s.id is null or s.state <> 'stored' or not s.mime = any (r.mimes) or s.bytes > r.max_bytes or s.sha256 is null then
    return null;
  end if;
  v_until := now() + make_interval(mins => coalesce(((select private.knobs()) ->> 'file_reservation_minutes')::int, 125));
  v_path := 'org/' || c.org_id::text || '/hiring/' || v_id::text;
  insert into docs.files (id, org_id, bucket, path, purpose, name, mime, bytes, uploaded_by, state, reserved_until)
  values (v_id, c.org_id, 'firm-files', v_path, 'hiring', s.name, s.mime, s.bytes, null, 'reserved', v_until);
  perform private.enqueue('docs.expire_reservation', v_id::text, c.org_id, '{}'::jsonb, v_until);
  return jsonb_build_object('org_id', c.org_id, 'file_id', v_id, 'bucket', 'firm-files', 'path', v_path,
                            'source_bucket', s.bucket, 'source_path', s.path, 'sha256', s.sha256, 'mime', s.mime);
end
$$;
