-- msg.transcribe_audio is due for every audio received still waiting for its transcript with no job for it (E: the
-- hourly net).
create or replace function worker.reconcile_transcribe_audio() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('msg.transcribe_audio', m.id::text, m.org_id, '{}'::jsonb, now()))::int
  from msg.messages m
  where m.transcript_state = 'waiting'
    and not exists (select 1 from ops.jobs j where j.kind = 'msg.transcribe_audio' and j.key = m.id::text)
$$;
