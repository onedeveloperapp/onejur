-- A candidate leaves the firm's selection with everything of them (parity TR-071; LGPD): their marks and comments, the
-- lines of their history, their résumé's row, and its bytes after, by the queue (ops.storage_remove), never inside
-- the request. Called by closing a vacancy for who did not agree to the talent bank, and by leaving the bank. Answers
-- whether a résumé went.
create or replace function private.candidate_forget(p_candidate uuid) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c work.candidates;
  f docs.files;
begin
  select * into c from work.candidates x where x.id = p_candidate for update;
  if not found then
    return false;
  end if;
  delete from work.candidates where id = c.id;
  delete from ops.entity_events e where e.entity_type = 'candidate' and e.entity_id = c.id::text;
  delete from ops.attention a where a.org_id = c.org_id and a.subject_type = 'candidate'
    and a.subject_id = c.id::text;
  if c.resume_file_id is null then
    return false;
  end if;
  delete from docs.files x where x.id = c.resume_file_id returning * into f;
  if f.id is not null then
    perform private.enqueue('ops.storage_remove', f.bucket || ':' || f.path, f.org_id,
      jsonb_build_object('bucket', f.bucket, 'path', f.path), now());
  end if;
  return f.id is not null;
end
$$;
