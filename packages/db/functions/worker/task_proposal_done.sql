-- A task OneJur proposed from a conversation, kept for the panel that waits (parity TR-A03): what passed the rule's
-- checks (taskProposalOf), or the code of why there is none; on the record of what OneJur did, as assisted work (a
-- person applies it). Returns whether it was written.
create or replace function worker.task_proposal_done(p_id uuid, p_result jsonb, p_code text, p_run uuid) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  x work.task_proposals;
begin
  select * into x from work.task_proposals y where y.id = p_id and y.status = 'waiting' for update;
  if not found then
    return false;
  end if;
  if p_result is not null and jsonb_typeof(p_result) = 'object' then
    update work.task_proposals set status = 'done', result = p_result, code = null, run_id = p_run, finished_at = now()
    where id = x.id;
    perform private.record_work('work.task_proposed', x.org_id, null, 'conversation', x.conversation_id::text, true);
  else
    update work.task_proposals
    set status = 'failed', code = coalesce(left(regexp_replace(coalesce(p_code, 'failed'), '[^a-z0-9_.-]', '_', 'g'), 64),
                                           'failed'),
        run_id = p_run, finished_at = now()
    where id = x.id;
  end if;
  return true;
end
$$;
