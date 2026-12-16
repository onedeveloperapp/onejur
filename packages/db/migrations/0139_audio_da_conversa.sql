-- 0139 · audio-da-conversa · onejur-simuladores · 2026-12-16
-- An audio a client sends in a conversation, heard (parity AT-012, AT-019; D26; the user, 2026-12-16: Gemini where
-- Anthropic does not serve, such as the audios of the WhatsApp Web). Until now OneJur's turn read an audio as
-- "[audio]" and answered nothing of what the person said; now its text is kept on the message, written by the version
-- of caso.relato.transcricao (a provider that hears audio), and the turn waits for it a short while.
--   msg.messages  gains the transcript of an audio received and where it stands (waiting, ready, failed).
alter table msg.messages
  add column transcript text,
  add column transcript_state text,
  add constraint messages_transcript check (coalesce(char_length(transcript), 0) <= 8000
    and (transcript_state is null or transcript_state in ('waiting', 'ready', 'failed'))
    and (transcript is null or transcript_state = 'ready'));
