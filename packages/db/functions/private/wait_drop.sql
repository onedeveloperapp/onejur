-- The open wait of a conversation dropped, never counted (parity AT-052), with why; only one of the owner given, when
-- one is.
create or replace function private.wait_drop(p_conversation uuid, p_why text, p_owner text default null) returns void
language sql volatile security definer set search_path = ''
as $$
  update msg.waits
  set dropped_at = now(), dropped_why = p_why
  where conversation_id = p_conversation and ended_at is null and dropped_at is null
    and (p_owner is null or owner = p_owner)
$$;
