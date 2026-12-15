-- What came of a filing sent through the court's channel (the owner, 2026-12-15, D53; parity TB-078, TB-079), as the
-- MNI answered it:
--   filed        the court took it: with the lawsuit's number, the lawsuit is in court, the receipt kept as OneJur's;
--                with no number read (or one the firm already has), it is unknown until the DJEN or a lawyer gives
--                the number (filing.lookup_djen), and the rest of the batch goes on;
--   refused      the court answered it did not take it: refused with its words, nothing filed, its lawyer told on
--                the bell, and the package checked again;
--   unavailable  the court could not be reached and nothing was sent: reserved again and the batch approved again,
--                for the job's next try;
--   unknown      it may have reached the court and no answer was read: never sent again by itself, the batch stops,
--                and a lawyer looks in the court's system.
-- Answers the code.
create or replace function worker.mni_submission_result(
  p_submission uuid,
  p_claim int,
  p_outcome text,
  p_number text,
  p_protocol text,
  p_receipt_file uuid,
  p_message text
) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s filing.submissions;
  l lawsuits.lawsuits;
  v_number text := nullif(regexp_replace(coalesce(p_number, ''), '\D', '', 'g'), '');
  v_file uuid;
  v_answer jsonb := jsonb_strip_nulls(jsonb_build_object(
    'protocol', left(nullif(btrim(coalesce(p_protocol, '')), ''), 120),
    'message', left(nullif(btrim(coalesce(p_message, '')), ''), 1000)));
  v_user uuid;
begin
  select * into s from filing.submissions x where x.id = p_submission for update;
  if not found or s.claims <> p_claim or s.state <> 'sending' or s.channel <> 'mni' then
    return 'not_working';
  end if;
  if p_outcome is null or p_outcome not in ('filed', 'refused', 'unavailable', 'unknown') then
    raise exception 'outcome_invalid' using errcode = '22023';
  end if;
  select * into l from lawsuits.lawsuits x where x.id = s.lawsuit_id for update;
  v_user := (select b.user_id from filing.batches b where b.id = s.batch_id);
  if p_outcome = 'unavailable' then
    update filing.submissions set state = 'reserved', sending_at = null, failure = 'court_unavailable',
      updated_at = now()
    where id = s.id;
    -- The batch goes back to approved, so the job's next try takes it again under a new number.
    update filing.batches set status = 'approved', turn = 'platform', waiting_for = null
    where id = s.batch_id and status = 'running';
    return 'unavailable';
  end if;
  update filing.submissions set answer = v_answer, updated_at = now() where id = s.id;
  if p_outcome = 'filed' then
    v_file := (select f.id from docs.files f where f.id = p_receipt_file and f.org_id = s.org_id
               and f.purpose = 'filing_receipt');
    if v_number ~ '^[0-9]{20}$' and private.submission_filed(s.id, v_number, v_file, 'filing.submission_filed') then
      return 'filed';
    end if;
    update filing.submissions set state = 'unknown', failure = 'number_unread', ended_at = now(), updated_at = now()
    where id = s.id;
    perform private.record_event('case', l.case_id::text, s.org_id, 'case.filing_unknown',
      jsonb_build_object('submission', s.id, 'batch', s.batch_id, 'channel', 'mni'));
    perform private.attention_open('filing.submission_unknown', s.org_id, 'submission', s.id::text, l.case_id,
      v_user, null, null, null, jsonb_build_object('court', l.court, 'state', 'unknown'));
    return 'number_unread';
  end if;
  if p_outcome = 'refused' then
    update filing.submissions set state = 'refused', failure = 'court_refused', ended_at = now(), updated_at = now()
    where id = s.id;
    perform private.record_event('case', l.case_id::text, s.org_id, 'case.filing_refused',
      jsonb_build_object('submission', s.id, 'batch', s.batch_id, 'channel', 'mni'));
    perform private.notify(v_user, s.org_id, 'protocolo', 'tribunais.bell.filing_refused', 'filing_refused:' || s.id::text,
      jsonb_build_object('court', l.court), '/casos/' || l.case_id::text);
    perform private.enqueue('filing.package_check', s.package_id::text, s.org_id);
    return 'refused';
  end if;
  update filing.submissions set state = 'unknown', failure = 'no_answer', ended_at = now(), updated_at = now()
  where id = s.id;
  perform private.record_event('case', l.case_id::text, s.org_id, 'case.filing_unknown',
    jsonb_build_object('submission', s.id, 'batch', s.batch_id, 'channel', 'mni'));
  perform private.attention_open('filing.submission_unknown', s.org_id, 'submission', s.id::text, l.case_id,
    v_user, null, null, null, jsonb_build_object('court', l.court, 'state', 'unknown'));
  perform private.screen_batch_stop(s.batch_id, 'unknown');
  return 'unknown';
end
$$;
