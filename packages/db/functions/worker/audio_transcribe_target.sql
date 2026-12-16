-- What the hearing of an audio a client sent in a conversation reads (msg.transcribe_audio; the user, 2026-12-16): the
-- audio's place, type, size and state, of a message still waiting for its transcript. Null otherwise.
create or replace function worker.audio_transcribe_target(p_message uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('org_id', m.org_id, 'conversation_id', m.conversation_id, 'bucket', f.bucket,
                            'path', f.path, 'mime', f.mime, 'bytes', f.bytes, 'file_state', f.state)
  from msg.messages m join docs.files f on f.id = m.media_file_id
  where m.id = p_message and m.kind = 'audio' and m.direction = 'in' and m.transcript_state = 'waiting'
$$;
