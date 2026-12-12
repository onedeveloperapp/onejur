-- The predicate of msg.draft_waits (the hourly check of attention): each answer of OneJur that waits for a person to
-- press "Enviar", since it was written.
create or replace function private.attention_draft_waits() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select w.org_id, 'conversation', w.conversation_id::text, null::uuid, null::uuid, w.draft_at,
         null::timestamptz, null::timestamptz, '{}'::jsonb, null::core.firm_function[]
  from msg.conversation_flow w
  where w.draft is not null
$$;
