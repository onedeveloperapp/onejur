-- What OneJur reads of a résumé (parity TR-069; work.resume_read): the candidate's firm, the résumé's file (where its
-- bytes are, its type, its size, its hash and whether it is still being measured) and the vacancy's criteria by their
-- numbers; never the candidate's name nor contact. Null when the candidate no longer waits a reading. Only the worker.
create or replace function worker.resume_read_target(p_candidate uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', c.org_id, 'candidate_id', c.id, 'file_state', f.state, 'bucket', f.bucket, 'path', f.path,
    'mime', f.mime, 'bytes', f.bytes, 'sha256', f.sha256,
    'criteria', coalesce((select jsonb_agg(jsonb_build_object('id', vc.id, 'position', vc.position, 'text', vc.text)
                                           order by vc.position)
                          from work.vacancy_criteria vc where vc.vacancy_id = c.vacancy_id), '[]'::jsonb))
  from work.candidates c
  left join docs.files f on f.id = c.resume_file_id
  where c.id = p_candidate and c.reading = 'waiting' and c.vacancy_id is not null
$$;
