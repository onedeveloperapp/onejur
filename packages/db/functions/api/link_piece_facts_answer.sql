-- The client confirms on their link the facts of the petition, or says what is wrong in them (parity IA-044): confirmed,
-- OneJur may approve the petition by itself where the firm lets it; said wrong, a petition not approved goes back to
-- OneJur with the client's words, and an approved one waits for a lawyer. Only facts ready and not yet answered.
create or replace function api.link_piece_facts_answer(p_token text, p_answer text, p_note text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s cases.client_link_state := private.client_link_open(p_token);
  f lawsuits.piece_facts;
  p lawsuits.pieces;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if p_answer is null or p_answer not in ('confirmed', 'contested') then
    raise exception 'answer_invalid' using errcode = '22023';
  end if;
  if p_answer = 'contested' and (v_note is null or char_length(v_note) not between 3 and 2000) then
    raise exception 'note_required' using errcode = '22023';
  end if;
  select * into f from lawsuits.piece_facts x where x.case_id = s.case_id and x.status = 'ready'
  order by x.updated_at desc limit 1 for update;
  if not found then
    raise exception 'facts_not_ready' using errcode = '22023';
  end if;
  select * into p from lawsuits.pieces x where x.id = f.piece_id for update;
  update lawsuits.piece_facts
  set status = case when p_answer = 'confirmed' then 'confirmed' else 'corrected' end,
      client_note = case when p_answer = 'contested' then v_note end, answered_at = now(), updated_at = now()
  where piece_id = f.piece_id;
  perform private.record_audit('lawsuits.piece_facts_answered', s.org_id, 'piece', f.piece_id::text,
    jsonb_build_object('answer', p_answer));
  perform private.record_event('case', s.case_id::text, s.org_id, 'case.piece_facts_' || p_answer, '{}'::jsonb);
  if p_answer = 'confirmed' then
    perform private.piece_auto_approve(f.piece_id);
  elsif p.status = 'review' and p.version = f.version then
    -- Written again by OneJur with what the client said: the facts of the new version are asked again.
    update lawsuits.pieces
    set status = 'writing', revise_note = left('O cliente conferiu os fatos da petição e disse que algo está errado: '
                                                || v_note, 2000),
        updated_at = now()
    where id = p.id;
    perform private.attention_close('lawsuits.piece_review', s.org_id, 'piece', p.id::text);
    perform private.enqueue('lawsuits.piece_write', p.id::text, s.org_id);
  else
    perform private.attention_open('lawsuits.piece_review', s.org_id, 'piece', p.id::text, p.case_id);
  end if;
  perform private.enqueue('cases.state', s.case_id::text, s.org_id);
  return p_answer;
end
$$;
