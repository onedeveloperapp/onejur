-- An answer to what the account lacked given (parity CA-032), by the client on the link or a person of the firm for
-- them: kept with who and when; once the round has no question open, the order of the facts is written again with the
-- answers (a round about the account), and an answer about the contact a court's screen asks is read into the person's
-- record (TB-081). Refuses an answer of another case, or one already given. Returns whether the round is complete.
create or replace function private.answer_given(p_case uuid, p_answer uuid, p_text text, p_by text) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  n cases.answers;
  v_text text := btrim(coalesce(p_text, ''));
begin
  if char_length(v_text) not between 1 and 4000 then
    raise exception 'answer_invalid' using errcode = '22023';
  end if;
  select * into n from cases.answers x where x.id = p_answer and x.case_id = p_case for update;
  if not found then
    raise exception 'question_not_found' using errcode = 'P0002';
  end if;
  if n.answer is not null then
    raise exception 'question_answered' using errcode = '22023';
  end if;
  update cases.answers
  set answer = v_text, answered_by = p_by, answered_at = now(),
      channel = case when p_by = 'firm' then 'firm' else 'link' end,
      answered_person = case when p_by = 'firm' then auth.uid() end
  where id = n.id;
  perform private.record_event('case', p_case::text, n.org_id, 'case.question_answered',
    jsonb_build_object('round', n.round, 'code', n.code, 'by', p_by));
  -- An answer about the contact a court's screen asks is read by the rule into the person's record (TB-081).
  if n.person_id is not null then
    perform private.enqueue('cases.contact_read', n.id::text, n.org_id);
  end if;
  if exists (select 1 from cases.answers x where x.case_id = p_case and x.answer is null) then
    perform private.enqueue('cases.state', p_case::text, n.org_id);
    return false;
  end if;
  -- The order of the facts is written again only for a round about the account; then what waited for the round to
  -- end is asked (the contact a court's screen asks, TB-081).
  if exists (select 1 from cases.answers x where x.case_id = p_case and x.round = n.round and x.person_id is null) then
    perform private.account_take(p_case);
    perform private.contact_ask(p_case);
  end if;
  perform private.enqueue('cases.state', p_case::text, n.org_id);
  return true;
end
$$;
