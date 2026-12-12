-- The state of a need, from the documents that answer it (parity CA-036, CA-037): accepted once one was accepted; to
-- decide while one waits for a person, a check that failed included; checking or sending while one is on its way; refused with the newest refusal's
-- reason when that is all there is; owed, or the not_have the client said, when nothing answers it. Points at the
-- document that gave its state. Moves state_since only when the state changes, and then asks the case's advance.
create or replace function private.need_sync(p_need uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  n cases.needs;
  d docs.case_documents;
  v_state text;
begin
  select * into n from cases.needs x where x.id = p_need for update;
  if not found then
    return null;
  end if;
  select * into d from docs.case_documents x
  where x.need_id = n.id
  order by case x.state when 'accepted' then 0 when 'to_decide' then 1 when 'failed' then 1 when 'checking' then 2
                        when 'sending' then 3 else 4 end,
           x.created_at desc
  limit 1;
  v_state := case
    when d.id is null then case when n.state = 'not_have' then 'not_have' else 'owed' end
    when d.state = 'failed' then 'to_decide'
    else d.state
  end;
  update cases.needs set
    state = v_state,
    document_id = d.id,
    reason = case when v_state = 'refused' then d.reason end,
    state_since = case when state is distinct from v_state then now() else state_since end
  where id = n.id and (state, document_id, reason) is distinct from
        (v_state, d.id, case when v_state = 'refused' then d.reason end);
  -- A need that moved may make the case's papers due (worker.case_advance).
  if found and v_state is distinct from n.state then
    perform private.enqueue('cases.advance', n.case_id::text, n.org_id);
    -- A refused document, or the last one received, is told to the client (parity AT-058), a minute later so the
    -- documents decided together are told together.
    if v_state in ('refused', 'accepted', 'not_have') then
      perform private.enqueue('msg.client_notice', n.case_id::text, n.org_id, '{}'::jsonb, now() + interval '1 minute');
    end if;
    -- An identity accepted may begin the check of the client's data in the conversation (AT-042).
    if v_state = 'accepted' and n.kind = 'identity' then
      perform private.enqueue('msg.data_check', v.id::text, v.org_id, '{}'::jsonb, now() + interval '30 seconds')
      from msg.conversations v join cases.parties x on x.person_id = v.person_id
      where x.case_id = n.case_id and v.org_id = n.org_id;
    end if;
  end if;
  return v_state;
end
$$;
