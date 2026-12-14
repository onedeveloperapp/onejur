-- The runner is about to press what may send a lawsuit to the court (parity TB-091): only while its batch runs, under
-- its number, for a package nothing holds, and, while OneJur learns the system, only after its lawyer confirmed it at the
-- court's summary. Marked as going before the press, so a filing that may have reached the court is never sent again by
-- itself. A package that changed is let go with why. Answers {ok, code}.
create or replace function worker.screen_submission_sending(p_submission uuid, p_claim int) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s filing.submissions;
  b filing.batches;
  v_blocker text;
begin
  select * into s from filing.submissions x where x.id = p_submission for update;
  if not found or s.state <> 'reserved' or s.claims <> p_claim or s.batch_id is null then
    return jsonb_build_object('ok', false, 'code', 'not_working');
  end if;
  select * into b from filing.batches x where x.id = s.batch_id for update;
  if b.status <> 'running' then
    return jsonb_build_object('ok', false, 'code', 'batch_not_running');
  end if;
  if s.learning and s.confirmed_at is null then
    return jsonb_build_object('ok', false, 'code', 'awaits_confirmation');
  end if;
  v_blocker := private.screen_blocker(s.id);
  if v_blocker is not null then
    update filing.submissions set state = 'released', failure = v_blocker, ended_at = now(), updated_at = now()
    where id = s.id;
    perform private.enqueue('filing.package_check', s.package_id::text, s.org_id);
    return jsonb_build_object('ok', false, 'code', v_blocker);
  end if;
  update filing.submissions set state = 'sending', sending_at = now(), attempts = attempts + 1, updated_at = now()
  where id = s.id;
  return jsonb_build_object('ok', true, 'code', 'sending');
end
$$;
