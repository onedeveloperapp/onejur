-- The attendant's answer on the test phone (msg.attendant_test; parity AT-038): the answer added to the test
-- conversation, the triage kept for the next message, and what the attendant would do; or the test closed as failed
-- with why. Written once, only while it waits.
create or replace function worker.attendant_test_done(p_test uuid, p_reply text, p_intake jsonb, p_outcome jsonb,
                                                      p_code text) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_reply text := nullif(left(btrim(coalesce(p_reply, '')), 4096), '');
begin
  update msg.attendant_tests t
  set messages = case when v_reply is not null
                      then t.messages || jsonb_build_array(jsonb_build_object('de', 'onejur', 'texto', v_reply))
                      else t.messages end,
      intake = case when jsonb_typeof(p_intake) = 'object' then p_intake end,
      outcome = case when jsonb_typeof(p_outcome) = 'object' then p_outcome end,
      status = case when p_code is null then 'done' else 'failed' end,
      code = case when p_code ~ '^[a-z0-9_.-]{1,64}$' then p_code when p_code is not null then 'failed' end,
      finished_at = now()
  where t.id = p_test and t.status = 'waiting';
  return found;
end
$$;
