-- A filing the court took, with its number (parity TB-079, TB-086, TB-094): the receipt kept as OneJur's, the
-- submission and the lawsuit filed with the number, the case moved to court once no lawsuit of it is still planned, and
-- the client told. False when the number is not one, or some lawsuit of the firm already has it.
create or replace function private.submission_filed(p_submission uuid, p_number text, p_file uuid, p_work text)
returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s filing.submissions;
  l lawsuits.lawsuits;
begin
  select * into s from filing.submissions x where x.id = p_submission for update;
  select * into l from lawsuits.lawsuits x where x.id = s.lawsuit_id for update;
  if p_number !~ '^[0-9]{20}$' or l.status <> 'planned'
     or exists (select 1 from lawsuits.lawsuits x where x.org_id = s.org_id and x.cnj = p_number) then
    return false;
  end if;
  insert into filing.receipts (org_id, lawsuit_id, package_id, submission_id, number, filed_on, file_id)
  values (s.org_id, l.id, s.package_id, s.id, p_number, private.brasilia_today(), p_file);
  update filing.submissions set state = 'filed', number = p_number, failure = null,
    ended_at = coalesce(ended_at, now()), updated_at = now()
  where id = s.id;
  update lawsuits.lawsuits set status = 'filed', cnj = p_number, filed_on = private.brasilia_today(), updated_at = now()
  where id = l.id;
  if not exists (select 1 from lawsuits.lawsuits x where x.case_id = l.case_id and x.status = 'planned') then
    update cases.cases set stage = 'filed' where id = l.case_id and stage not in ('filed', 'closed', 'refused');
  end if;
  perform private.attention_close('filing.submission_unknown', s.org_id, 'submission', s.id::text);
  perform private.record_work(p_work, s.org_id, l.case_id, 'lawsuit', l.id::text);
  perform private.record_event('case', l.case_id::text, s.org_id, 'case.lawsuit_filed',
    jsonb_build_object('number', p_number, 'day', private.brasilia_today(), 'channel', s.channel));
  perform private.enqueue('msg.client_notice', l.case_id::text, s.org_id);
  perform private.enqueue('cases.state', l.case_id::text, s.org_id);
  return true;
end
$$;
