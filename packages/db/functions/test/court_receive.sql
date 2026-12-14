-- The test court receives a package a lawyer's batch sent it (parity TB-105, TB-078, TB-079): it gives the lawsuit a
-- number of 2099 with its check digits and hands the receipt; the lawsuit is filed, the case goes to court and the
-- client is told, as a real court's receipt does. Only a test case of the link's firm, once. Returns the number.
create or replace function test.court_receive(p_token text, p_submission uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := test.court_firm(p_token);
  s filing.submissions;
  l lawsuits.lawsuits;
  v_number text;
  v_seq bigint;
begin
  if firm is null then
    raise exception 'link_invalid' using errcode = '42501';
  end if;
  select * into s from filing.submissions x
  where x.id = p_submission and x.org_id = firm and x.channel = 'test_court' and x.state = 'reserved' for update;
  if not found then
    raise exception 'submission_not_found' using errcode = 'P0002';
  end if;
  select * into l from lawsuits.lawsuits x where x.id = s.lawsuit_id for update;
  if l.status <> 'planned' or not exists (select 1 from cases.cases c where c.id = l.case_id and c.is_test) then
    raise exception 'not_a_test_case' using errcode = '22023';
  end if;
  update filing.submissions set state = 'sending', sending_at = now(), attempts = attempts + 1, updated_at = now()
  where id = s.id;
  -- The court's own sequence: one past the highest number it gave in this court.
  select coalesce(max(substr(x.cnj, 1, 7)::bigint), 0) + 1 into v_seq
  from lawsuits.lawsuits x where x.cnj is not null and substr(x.cnj, 10, 4) = '2099' and x.court = l.court;
  v_number := test.cnj_for(l.court, v_seq);
  while exists (select 1 from lawsuits.lawsuits x where x.org_id = firm and x.cnj = v_number) loop
    v_seq := v_seq + 1;
    v_number := test.cnj_for(l.court, v_seq);
  end loop;
  insert into filing.receipts (org_id, lawsuit_id, package_id, submission_id, number, filed_on)
  values (firm, l.id, s.package_id, s.id, v_number, private.brasilia_today());
  update filing.submissions set state = 'filed', number = v_number, ended_at = now(), updated_at = now() where id = s.id;
  update lawsuits.lawsuits set status = 'filed', cnj = v_number, filed_on = private.brasilia_today() where id = l.id;
  insert into test.court_lawsuits (lawsuit_id, org_id) values (l.id, firm) on conflict do nothing;
  if not exists (select 1 from lawsuits.lawsuits x where x.case_id = l.case_id and x.status = 'planned') then
    update cases.cases set stage = 'filed' where id = l.case_id and stage not in ('filed', 'closed', 'refused');
  end if;
  if s.batch_id is not null and not exists (select 1 from filing.submissions x where x.batch_id = s.batch_id
                                            and x.state in ('reserved', 'sending')) then
    update filing.batches set status = 'done', turn = null, ended_at = now() where id = s.batch_id;
  end if;
  perform private.record_work('filing.submission_filed', firm, l.case_id, 'lawsuit', l.id::text);
  perform private.record_event('case', l.case_id::text, firm, 'case.lawsuit_filed',
    jsonb_build_object('number', v_number, 'day', private.brasilia_today(), 'test', true));
  perform private.enqueue('msg.client_notice', l.case_id::text, firm);
  perform private.enqueue('cases.state', l.case_id::text, firm);
  return v_number;
end
$$;
