-- The open tasks of a conversation (parity TR-039: the contact's card lists them), for whoever of the firm reads it,
-- with how many there are. Null when the conversation is not of the person's firm.
create or replace function api.conversation_tasks(p_conversation uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select case when not exists (select 1 from msg.conversations v
                               where v.id = p_conversation and v.org_id = private.task_reader()) then null
  else jsonb_build_object(
    'count', (select count(*) from work.tasks t where t.conversation_id = p_conversation and t.done_at is null),
    'items', coalesce((select jsonb_agg(private.task_card(x) order by x.due_on nulls last, x.position, x.id)
                       from (select t.* from work.tasks t
                             where t.conversation_id = p_conversation and t.done_at is null
                             order by t.due_on nulls last, t.position, t.id limit 20) x), '[]'::jsonb)
  ) end
$$;
