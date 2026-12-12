-- The client answers on the link a question about what their account lacks (parity CA-032, CA-073). Returns whether the
-- round is complete, which has the order of the facts written again with the answers.
create or replace function api.link_answer(p_token text, p_answer uuid, p_text text) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s cases.client_link_state := private.client_link_open(p_token);
  v_done boolean;
begin
  v_done := private.answer_given(s.case_id, p_answer, p_text, 'client');
  perform private.record_audit('cases.question_answered', s.org_id, 'case', s.case_id::text,
    jsonb_build_object('by', 'client'));
  return v_done;
end
$$;
