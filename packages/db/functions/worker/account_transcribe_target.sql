-- What the transcription of an account reads (cases.account_transcribe): the audio's place, type, size and state, of an
-- account still being transcribed. Null otherwise.
create or replace function worker.account_transcribe_target(p_account uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('org_id', a.org_id, 'case_id', a.case_id, 'bucket', f.bucket, 'path', f.path,
                            'mime', f.mime, 'bytes', f.bytes, 'file_state', f.state)
  from cases.accounts a join docs.files f on f.id = a.file_id
  where a.id = p_account and a.state = 'transcribing'
$$;
