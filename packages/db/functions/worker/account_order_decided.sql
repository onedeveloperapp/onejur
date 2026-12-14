-- An order of the facts that waited for a person, decided where the AI's answers are decided (the task's on_decided,
-- cases.account_decided): approved (as it came or corrected), it is the case's order and the client confirms it;
-- rejected, it waits for the firm to complete the account; returned with what to change, OneJur writes it again with
-- the note. Only the order that still waits for that approval. Returns what it did.
create or replace function worker.account_order_decided(p_approval uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  a ai.approvals;
  o cases.account_order;
begin
  select * into a from ai.approvals x where x.id = p_approval;
  if not found then
    return 'gone';
  end if;
  select * into o from cases.account_order x where x.approval_id = a.id for update;
  if not found or o.state <> 'to_approve' then
    return 'nothing';
  end if;
  if a.status = 'approved' and char_length(btrim(coalesce(a.final_output ->> 'cronologia', ''))) between 1 and 20000 then
    update cases.account_order
    set state = 'ready', state_since = now(), chronology = btrim(a.final_output ->> 'cronologia'),
        missing = coalesce((select array_agg(m) from jsonb_array_elements_text(coalesce(a.final_output -> 'faltam', '[]'::jsonb)) m
                            where m in ('aviso', 'solucao', 'chegada', 'assistencia', 'gastos', 'consequencias', 'parte',
                                        'pedido')), '{}'),
        questions = coalesce(a.final_output -> 'perguntas', '[]'::jsonb),
        opponent = a.final_output -> 'parte_contraria', place = a.final_output -> 'local_dos_fatos',
        decided_how = 'person', updated_at = now()
    where case_id = o.case_id;
    perform private.record_event('case', o.case_id::text, o.org_id, 'case.order_approved', '{}'::jsonb);
    perform private.record_work('cases.account_ordered', o.org_id, o.case_id, 'case', o.case_id::text, true);
    perform private.order_questions(o.case_id);
  elsif a.status = 'rejected' then
    update cases.account_order set state = 'rejected', state_since = now(), decided_how = 'person', updated_at = now()
    where case_id = o.case_id;
    perform private.record_event('case', o.case_id::text, o.org_id, 'case.order_rejected', '{}'::jsonb);
  elsif a.status = 'returned' then
    update cases.account_order set firm_note = left(a.decision_note, 2000), rounds = greatest(rounds - 1, 0),
      updated_at = now()
    where case_id = o.case_id;
    perform private.account_take(o.case_id);
  else
    return 'waits';
  end if;
  perform private.enqueue('cases.state', o.case_id::text, o.org_id);
  -- An order in order may let OneJur start or write again the petition (private.piece_due, private.piece_redo).
  perform private.enqueue('cases.advance', o.case_id::text, o.org_id);
  return a.status;
end
$$;
