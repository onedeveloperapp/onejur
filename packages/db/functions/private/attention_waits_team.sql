-- The predicate of msg.waits_team (the hourly check of attention): each conversation OneJur passed to the team, since
-- it did, for the functions that answer clients.
create or replace function private.attention_waits_team() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select w.org_id, 'conversation', w.conversation_id::text, null::uuid, null::uuid, w.waits_team_since,
         null::timestamptz, null::timestamptz, '{}'::jsonb, null::core.firm_function[]
  from msg.conversation_flow w
  where w.waits_team_since is not null
$$;
