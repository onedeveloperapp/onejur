-- The predicate of msg.waits_team (the hourly check of attention; parity AT-052, AT-053): each client's wait open on
-- the team's side, since it began, for the person who holds the conversation or, while nobody does, for whoever
-- answers clients. The same rule the waits' trigger keeps (private.waits_attention).
create or replace function private.attention_waits_team() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select w.org_id, 'conversation', w.conversation_id::text, null::uuid, c.held_by, w.started_at,
         null::timestamptz, null::timestamptz, '{}'::jsonb, null::core.firm_function[]
  from msg.waits w join msg.conversations c on c.id = w.conversation_id
  where w.ended_at is null and w.dropped_at is null and w.owner = 'team'
$$;
