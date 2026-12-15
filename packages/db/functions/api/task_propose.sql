-- A person who attends asks OneJur to propose a task from a conversation (parity TR-A03; M7, item I: tasks from
-- conversations are proposed by the AI and applied by a person): the proposal is written by the job
-- work.task_from_conversation on the interactive lane while the person waits; nothing becomes a task until they apply
-- it. One waiting proposal of a person per conversation (the same is answered again); at most tasks.proposals_per_hour
-- a firm asks in an hour. Returns the proposal.
create or replace function api.task_propose(p_conversation uuid) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.task_actor();
  v_most int := coalesce(((select private.knobs()) -> 'tasks' ->> 'proposals_per_hour')::int, 30);
  v_id uuid;
begin
  if not exists (select 1 from msg.conversations v where v.id = p_conversation and v.org_id = firm) then
    raise exception 'conversation_not_found' using errcode = 'P0002';
  end if;
  select x.id into v_id from work.task_proposals x
  where x.conversation_id = p_conversation and x.user_id = auth.uid() and x.status = 'waiting';
  if v_id is not null then
    return v_id;
  end if;
  if (select count(*) from work.task_proposals x where x.org_id = firm and x.asked_at > now() - interval '1 hour')
     >= v_most then
    raise exception 'proposal_limit' using errcode = '54000';
  end if;
  insert into work.task_proposals (org_id, conversation_id, user_id) values (firm, p_conversation, auth.uid())
  returning id into v_id;
  perform private.enqueue('work.task_from_conversation', v_id::text, firm, '{}'::jsonb, now());
  perform private.record_audit('work.task_proposal_asked', firm, 'conversation', p_conversation::text, '{}'::jsonb);
  return v_id;
end
$$;
