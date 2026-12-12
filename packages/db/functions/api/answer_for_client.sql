-- A person of the firm answers for the client a question about what the account lacks, as the client told them
-- (parity CA-032: the firm may complete the account). Returns whether the round is complete.
create or replace function api.answer_for_client(p_case uuid, p_answer uuid, p_text text) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c cases.cases := private.account_case_writer(p_case);
  v_done boolean;
begin
  v_done := private.answer_given(c.id, p_answer, p_text, 'firm');
  perform private.record_audit('cases.question_answered', c.org_id, 'case', c.id::text,
    jsonb_build_object('by', 'firm'));
  return v_done;
end
$$;
