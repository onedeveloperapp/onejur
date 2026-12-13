-- The client confirms the order of the facts on the link, or says what is wrong in it (parity CA-031): confirmed, the
-- case goes on; said wrong, OneJur writes it again with what the client said, within the rounds the firm allows
-- (account_rounds), and past them it waits for a person of the firm. Only an order ready and not yet answered.
create or replace function api.link_order_answer(p_token text, p_answer text, p_note text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s cases.client_link_state := private.client_link_open(p_token);
  o cases.account_order;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if p_answer is null or p_answer not in ('confirmed', 'contested') then
    raise exception 'answer_invalid' using errcode = '22023';
  end if;
  if p_answer = 'contested' and (v_note is null or char_length(v_note) not between 3 and 2000) then
    raise exception 'note_required' using errcode = '22023';
  end if;
  select * into o from cases.account_order x where x.case_id = s.case_id for update;
  if not found or o.state <> 'ready' then
    raise exception 'order_not_ready' using errcode = '22023';
  end if;
  if o.client_answer is not null then
    return o.client_answer;
  end if;
  update cases.account_order
  set client_answer = p_answer, client_note = case when p_answer = 'contested' then v_note end, client_at = now(),
      updated_at = now()
  where case_id = o.case_id;
  perform private.record_audit('cases.order_answered', s.org_id, 'case', s.case_id::text,
    jsonb_build_object('answer', p_answer));
  perform private.record_event('case', s.case_id::text, s.org_id, 'case.order_' || p_answer, '{}'::jsonb);
  if p_answer = 'contested' and o.rounds < coalesce(((select private.knobs()) ->> 'account_rounds')::int, 3) then
    perform private.account_take(s.case_id);
  end if;
  perform private.enqueue('cases.state', s.case_id::text, s.org_id);
  perform private.enqueue('cases.advance', s.case_id::text, s.org_id);
  return p_answer;
end
$$;
