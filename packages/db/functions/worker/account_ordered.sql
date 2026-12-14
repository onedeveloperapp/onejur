-- The order of a case's facts written by OneJur (cases.account_order): ready (the decision chronology let OneJur act
-- alone), waiting for a person of the firm to check it (its approval), or failed with its code. A new order asks the
-- client to confirm it again; what the client said wrong and what the firm asked to change were read into it. Only an
-- order still being written. Returns what it did.
create or replace function worker.account_ordered(p_case uuid, p_outcome text, p_run uuid, p_approval uuid,
  p_code text, p_answer jsonb) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  o cases.account_order;
  v_missing text[];
begin
  select * into o from cases.account_order x where x.case_id = p_case for update;
  if not found or o.state <> 'ordering' then
    return 'nothing';
  end if;
  if p_outcome in ('ready', 'to_approve') and char_length(btrim(coalesce(p_answer ->> 'cronologia', ''))) between 1 and 20000 then
    select coalesce(array_agg(m), '{}') into v_missing
    from jsonb_array_elements_text(coalesce(p_answer -> 'faltam', '[]'::jsonb)) m
    where m in ('aviso', 'solucao', 'chegada', 'assistencia', 'gastos', 'consequencias', 'parte', 'pedido');
    update cases.account_order
    set state = p_outcome, state_since = now(), chronology = btrim(p_answer ->> 'cronologia'), missing = v_missing,
        questions = coalesce(p_answer -> 'perguntas', '[]'::jsonb),
        opponent = p_answer -> 'parte_contraria', place = p_answer -> 'local_dos_fatos', failed_code = null,
        run_id = p_run, approval_id = p_approval,
        decided_how = case when p_outcome = 'ready' then 'onejur' end,
        rounds = rounds + 1, client_answer = null, client_note = null, client_at = null, firm_note = null,
        updated_at = now()
    where case_id = o.case_id;
    perform private.record_event('case', o.case_id::text, o.org_id,
      case when p_outcome = 'ready' then 'case.order_written' else 'case.order_to_approve' end,
      jsonb_build_object('round', o.rounds + 1));
    if p_outcome = 'ready' then
      perform private.record_work('cases.account_ordered', o.org_id, o.case_id, 'case', o.case_id::text);
      perform private.order_questions(o.case_id);
    end if;
  else
    update cases.account_order
    set state = 'failed', state_since = now(), failed_code = coalesce(nullif(p_code, ''), 'order_failed'),
        run_id = p_run, updated_at = now()
    where case_id = o.case_id;
  end if;
  perform private.enqueue('cases.state', o.case_id::text, o.org_id);
  -- An order in order may let OneJur start or write again the petition (private.piece_due, private.piece_redo).
  perform private.enqueue('cases.advance', o.case_id::text, o.org_id);
  return p_outcome;
end
$$;
