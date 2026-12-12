-- A person of the firm decides the order of the facts that waits for them, on the case (parity CA-031; the decision
-- chronology): approved, it is the case's order and the client confirms it; returned with what to change, OneJur
-- writes it again with the note; rejected, with why, it waits for the firm to complete the account. An order that has
-- an approval is decided through it (api.decide_approval), by the functions its task names; one the task only watched
-- is decided here. Returns the verdict.
create or replace function api.order_decide(p_case uuid, p_verdict text, p_note text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c cases.cases := private.account_case_writer(p_case);
  o cases.account_order;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if p_verdict is null or p_verdict not in ('approved', 'returned', 'rejected') then
    raise exception 'verdict_invalid' using errcode = '22023';
  end if;
  if p_verdict <> 'approved' and (v_note is null or char_length(v_note) not between 3 and 2000) then
    raise exception 'note_required' using errcode = '22023';
  end if;
  if private.firm_function() is null or private.firm_function() not in ('socio', 'advogado', 'controladoria') then
    raise exception 'not_your_decision' using errcode = '42501';
  end if;
  select * into o from cases.account_order x where x.case_id = c.id for update;
  if not found or o.state <> 'to_approve' then
    raise exception 'order_not_waiting' using errcode = '22023';
  end if;
  if o.approval_id is not null then
    perform api.decide_approval(o.approval_id, p_verdict, null, v_note);
    perform worker.account_order_decided(o.approval_id);
  elsif p_verdict = 'approved' then
    update cases.account_order set state = 'ready', state_since = now(), decided_how = 'person', updated_at = now()
    where case_id = o.case_id;
    perform private.record_event('case', o.case_id::text, o.org_id, 'case.order_approved', '{}'::jsonb);
    perform private.order_questions(o.case_id);
  elsif p_verdict = 'rejected' then
    update cases.account_order set state = 'rejected', state_since = now(), decided_how = 'person', updated_at = now()
    where case_id = o.case_id;
    perform private.record_event('case', o.case_id::text, o.org_id, 'case.order_rejected', '{}'::jsonb);
  else
    update cases.account_order set firm_note = v_note, rounds = greatest(rounds - 1, 0), updated_at = now()
    where case_id = o.case_id;
    perform private.account_take(o.case_id);
  end if;
  perform private.record_audit('cases.order_decided', c.org_id, 'case', c.id::text,
    jsonb_build_object('verdict', p_verdict));
  perform private.enqueue('cases.state', c.id::text, c.org_id);
  return p_verdict;
end
$$;
