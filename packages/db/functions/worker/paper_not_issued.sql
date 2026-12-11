-- A paper that could not be issued (parity CA-047): incomplete, with what the record lacks (the person's CPF or
-- address, a signer of the firm with a registration), which the case says to the firm; or failed, with the code. Only
-- while it is being issued. The case's state is asked again. Answers the new state, or gone.
create or replace function worker.paper_not_issued(p_paper uuid, p_missing text[], p_problem text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  x docs.case_papers;
  v_state text := case when cardinality(coalesce(p_missing, '{}')) > 0 then 'incomplete' else 'failed' end;
begin
  select * into x from docs.case_papers p where p.id = p_paper and p.state = 'issuing' for update;
  if not found then
    return 'gone';
  end if;
  update docs.case_papers set state = v_state,
    missing = case when v_state = 'incomplete' then p_missing end,
    problem = case when v_state = 'failed' then coalesce(nullif(p_problem, ''), 'render_failed') end,
    state_since = now()
  where id = x.id;
  perform private.record_event('case', x.case_id::text, x.org_id,
    case v_state when 'incomplete' then 'case.paper_incomplete' else 'case.paper_failed' end,
    jsonb_build_object('paper', x.id, 'kind', x.kind, 'missing', p_missing, 'problem', p_problem));
  perform private.enqueue('cases.state', x.case_id::text, x.org_id);
  return v_state;
end
$$;
