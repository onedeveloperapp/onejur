-- What came of a filing the runner marked as going (parity TB-094, TB-078, TB-079): filed with the number the court's
-- receipt shows, kept with the receipt as OneJur's, the lawsuit in court, the case moved and the client told; and, where
-- the lawyer confirmed it while OneJur learned the system, the path it followed becomes the system's trusted one. A
-- receipt with no number read, or a number some lawsuit of the firm already has, is unknown: the batch stops, so a
-- lawyer looks in the court's system before anything goes again. Answers the code.
create or replace function worker.screen_submission_result(
  p_submission uuid,
  p_claim int,
  p_outcome text,
  p_number text,
  p_receipt_file uuid,
  p_failure text
) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s filing.submissions;
  l lawsuits.lawsuits;
  v_number text := nullif(regexp_replace(coalesce(p_number, ''), '\D', '', 'g'), '');
  v_file uuid;
  v_key text;
begin
  select * into s from filing.submissions x where x.id = p_submission for update;
  if not found or s.claims <> p_claim or s.state <> 'sending' then
    return 'not_working';
  end if;
  select * into l from lawsuits.lawsuits x where x.id = s.lawsuit_id for update;
  v_file := (select f.id from docs.files f where f.id = p_receipt_file and f.org_id = s.org_id
             and f.purpose = 'filing_receipt');
  if p_outcome = 'filed' and v_number ~ '^[0-9]{20}$' and l.status = 'planned'
     and not exists (select 1 from lawsuits.lawsuits x where x.org_id = s.org_id and x.cnj = v_number) then
    insert into filing.receipts (org_id, lawsuit_id, package_id, submission_id, number, filed_on, file_id)
    values (s.org_id, l.id, s.package_id, s.id, v_number, private.brasilia_today(), v_file);
    update filing.submissions set state = 'filed', number = v_number, ended_at = now(), updated_at = now()
    where id = s.id;
    update lawsuits.lawsuits set status = 'filed', cnj = v_number, filed_on = private.brasilia_today(),
      updated_at = now()
    where id = l.id;
    if not exists (select 1 from lawsuits.lawsuits x where x.case_id = l.case_id and x.status = 'planned') then
      update cases.cases set stage = 'filed' where id = l.case_id and stage not in ('filed', 'closed', 'refused');
    end if;
    if s.learning and s.confirmed_at is not null and s.map_id is not null then
      v_key := (select m.system_key from ref.screen_maps m where m.id = s.map_id and m.status = 'learning');
      if v_key is not null then
        update ref.screen_maps set status = 'retired', retired_at = now()
        where system_key = v_key and status = 'trusted';
        update ref.screen_maps set status = 'trusted', trusted_from = s.id, trusted_at = now() where id = s.map_id;
      end if;
    end if;
    perform private.record_work('filing.screen_filed', s.org_id, l.case_id, 'lawsuit', l.id::text);
    perform private.record_event('case', l.case_id::text, s.org_id, 'case.lawsuit_filed',
      jsonb_build_object('number', v_number, 'day', private.brasilia_today(), 'channel', s.channel));
    perform private.enqueue('msg.client_notice', l.case_id::text, s.org_id);
    perform private.enqueue('cases.state', l.case_id::text, s.org_id);
    return 'filed';
  end if;
  update filing.submissions set state = 'unknown', number = case when v_number ~ '^[0-9]{20}$' then v_number end,
    failure = left(coalesce(nullif(p_failure, ''), case when p_outcome = 'filed' then 'number_unread' else 'unknown' end),
                   40),
    ended_at = now(), updated_at = now()
  where id = s.id;
  perform private.record_event('case', l.case_id::text, s.org_id, 'case.filing_unknown',
    jsonb_build_object('submission', s.id, 'batch', s.batch_id));
  perform private.attention_open('filing.submission_unknown', s.org_id, 'submission', s.id::text, l.case_id,
    (select b.user_id from filing.batches b where b.id = s.batch_id), null, null, null,
    jsonb_build_object('court', l.court, 'state', 'unknown'));
  perform private.screen_batch_stop(s.batch_id, 'unknown');
  return 'unknown';
end
$$;
