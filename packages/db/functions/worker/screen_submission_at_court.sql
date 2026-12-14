-- What the lawyer's own press may have taken to the court (the court's receipt on the screen with nothing OneJur pressed
-- that may send, or their press while OneJur waited for their word): marked as going with no word and no check asked,
-- so what came of it is recorded and the filing is never let go with its package ready to be sent again.
create or replace function worker.screen_submission_at_court(p_submission uuid, p_claim int) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s filing.submissions;
begin
  select * into s from filing.submissions x where x.id = p_submission for update;
  if not found or s.claims <> p_claim or s.batch_id is null then
    return jsonb_build_object('ok', false, 'code', 'not_working');
  end if;
  if s.state = 'sending' then
    return jsonb_build_object('ok', true, 'code', 'sending');
  end if;
  if s.state <> 'reserved' then
    return jsonb_build_object('ok', false, 'code', 'not_working');
  end if;
  update filing.submissions set state = 'sending', sending_at = now(), attempts = attempts + 1, updated_at = now()
  where id = s.id;
  perform private.record_audit('filing.submission_at_court', s.org_id, 'submission', s.id::text,
    jsonb_build_object('batch', s.batch_id));
  return jsonb_build_object('ok', true, 'code', 'sending');
end
$$;
