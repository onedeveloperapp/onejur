-- The copy of the conversation's résumé reached its path (parity TR-072), applied in the transaction that ends its job:
-- the copy is kept with the hash the worker measured, which must be the original's, and becomes the candidate's résumé
-- while they still have none; OneJur reads it next (work.resume_read), as any résumé. A copy that does not join is
-- taken back at once. On the candidate's history and the record of OneJur's work. Answers attached, already_has or
-- hash_mismatch.
create or replace function worker.resume_copy_joined(p_candidate uuid, p_file uuid, p_source uuid, p_sha256 text,
  p_bytes bigint) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c work.candidates;
  f docs.files;
  s docs.files;
begin
  select * into f from docs.files x where x.id = p_file and x.purpose = 'hiring' for update;
  if not found or f.state <> 'reserved' then
    return 'gone';
  end if;
  select * into s from docs.files x where x.id = p_source;
  select * into c from work.candidates x where x.id = p_candidate for update;
  update docs.files
  set state = 'stored', sha256 = p_sha256, bytes = p_bytes, measured_at = now(), finished_at = now(),
      take_back_at = now() + interval '1 day'
  where id = f.id;
  if s.sha256 is distinct from p_sha256 then
    update docs.files set take_back_at = now() where id = f.id;
    perform private.enqueue('docs.take_back_upload', f.id::text, f.org_id, '{}'::jsonb, now());
    return 'hash_mismatch';
  end if;
  if c.id is null or c.resume_file_id is not null then
    update docs.files set take_back_at = now() where id = f.id;
    perform private.enqueue('docs.take_back_upload', f.id::text, f.org_id, '{}'::jsonb, now());
    return 'already_has';
  end if;
  update work.candidates
  set resume_file_id = f.id, reading = 'waiting', reading_code = null, read_at = null, updated_at = now()
  where id = c.id;
  perform private.record_event('candidate', c.id::text, c.org_id, 'candidate.resume_from_conversation', '{}'::jsonb);
  perform private.record_work('work.resume_from_conversation', c.org_id, null, 'candidate', c.id::text);
  perform private.enqueue('work.resume_read', c.id::text, c.org_id, '{}'::jsonb, now());
  return 'attached';
end
$$;
