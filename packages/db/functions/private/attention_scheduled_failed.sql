-- The predicate of msg.scheduled_failed (the hourly check of attention): each message for later that could not go out
-- and that its author has not set aside, for its author.
create or replace function private.attention_scheduled_failed() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select s.org_id, 'scheduled_message', s.id::text, null::uuid, s.author, s.done_at,
         null::timestamptz, null::timestamptz, jsonb_build_object('code', s.code, 'conversation', s.conversation_id),
         null::core.firm_function[]
  from msg.scheduled_messages s
  where s.status = 'failed' and s.author is not null and s.code <> 'author_left'
$$;
