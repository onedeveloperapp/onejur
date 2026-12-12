-- A media the vendor no longer has, or never had under this number (parity AT-012): the message says so.
create or replace function worker.media_gone(p_message uuid) returns void
language sql volatile security definer set search_path = ''
as $$
  update msg.messages set media_state = 'gone', updated_at = now()
  where id = p_message and media_file_id is null
$$;
