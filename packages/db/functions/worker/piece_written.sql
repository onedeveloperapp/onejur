-- A version OneJur wrote of a piece (parity IA-032, IA-034, IA-035), as the rule @onejur/rules/peca read it: its text,
-- what the AI asked to check, its reading (the sources, what is left to complete, the blockers of the gate) and its
-- hash, or why it could not be written. The piece then waits for a lawyer; where the gate passes and the firm lets
-- OneJur approve the text (piece_text), OneJur approves it, on that version and hash, and its issue is asked. Only a
-- piece being written. Returns the state it reached.
create or replace function worker.piece_written(
  p_piece uuid, p_model text, p_body text, p_notes jsonb, p_reading jsonb, p_hash text, p_run uuid, p_failure text
) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  p lawsuits.pieces;
  v_number int;
  v_auto boolean;
begin
  select * into p from lawsuits.pieces x where x.id = p_piece and x.status = 'writing' for update;
  if not found then
    return 'nothing';
  end if;
  if p_failure is not null then
    update lawsuits.pieces set status = 'failed', failure = p_failure, revise_note = null, updated_at = now()
    where id = p.id;
    perform private.attention_open('lawsuits.piece_review', p.org_id, 'piece', p.id::text, p.case_id);
    perform private.enqueue('cases.state', p.case_id::text, p.org_id);
    return 'failed';
  end if;
  v_number := p.version + 1;
  insert into lawsuits.piece_versions (piece_id, org_id, number, body, author, note, notes, reading, hash, run_id)
  values (p.id, p.org_id, v_number, p_body, 'onejur', p.revise_note, coalesce(p_notes, '[]'::jsonb), p_reading, p_hash,
          p_run);
  -- OneJur approves alone only a version the gate passes, where the firm lets it, and whose facts the client confirmed
  -- or the firm waived (IA-044); otherwise the facts are asked for the client and the piece waits.
  v_auto := jsonb_array_length(p_reading -> 'blockers') = 0
            and (select m.mode from private.autonomy_mode(p.org_id, 'piece_text') m) = 'auto'
            and private.piece_facts_ok(p.id, v_number);
  update lawsuits.pieces
  set version = v_number, revise_note = null, failure = null, model_ref = coalesce(p_model, model_ref),
      status = case when v_auto then 'approved' else 'review' end,
      approved_version = case when v_auto then v_number end, approved_hash = case when v_auto then p_hash end,
      approved_at = case when v_auto then now() end, approved_by = null, approved_alone = v_auto,
      updated_at = now()
  where id = p.id;
  perform private.record_work('lawsuits.piece_written', p.org_id, p.case_id, 'piece', p.id::text);
  perform private.record_event('case', p.case_id::text, p.org_id, 'case.piece_written',
    jsonb_build_object('version', v_number, 'approved', v_auto));
  if v_auto then
    perform private.record_work('lawsuits.piece_approved', p.org_id, p.case_id, 'piece', p.id::text);
    perform private.attention_close('lawsuits.piece_review', p.org_id, 'piece', p.id::text);
    perform private.enqueue('lawsuits.piece_issue', p.id::text, p.org_id);
  else
    perform private.attention_open('lawsuits.piece_review', p.org_id, 'piece', p.id::text, p.case_id);
    perform private.piece_facts_ask(p.id);
    -- What the version leaves to complete is asked of the client (IA-043).
    perform private.piece_ask_client(p.id);
  end if;
  perform private.enqueue('cases.state', p.case_id::text, p.org_id);
  return case when v_auto then 'approved' else 'review' end;
end
$$;
