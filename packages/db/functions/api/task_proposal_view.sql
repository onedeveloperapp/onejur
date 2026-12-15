-- A task OneJur proposed from a conversation, as the panel waits for it (parity TR-A03): read by the person who asked,
-- with the conversation it is of; null for anybody else.
create or replace function api.task_proposal_view(p_id uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('status', x.status, 'result', x.result, 'code', x.code, 'conversation_id', x.conversation_id)
  from work.task_proposals x
  where x.id = p_id and x.org_id = private.task_reader() and x.user_id = auth.uid()
$$;
