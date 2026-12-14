-- What the test court's page shows (parity TB-105): the test firm's name, the packages waiting at the court (sent by a
-- batch of a lawyer), and the lawsuits it holds, with the steps done and those it may take now.
create or replace function test.court_view(p_token text) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with f as (select test.court_firm(p_token) as org)
  select case when f.org is null then jsonb_build_object('found', false) else jsonb_build_object(
    'found', true,
    'firm', (select x.name from core.firms x where x.id = f.org),
    'waiting', coalesce((select jsonb_agg(jsonb_build_object(
        'submission', s.id, 'lawsuit', l.id, 'court', l.court, 'kind', l.kind, 'comarca', l.comarca,
        'case_number', (select c.number from cases.cases c where c.id = l.case_id),
        'files', (select count(*) from filing.package_items i where i.package_id = s.package_id))
        order by s.created_at)
      from filing.submissions s join lawsuits.lawsuits l on l.id = s.lawsuit_id
      where s.org_id = f.org and s.channel = 'test_court' and s.state = 'reserved'), '[]'::jsonb),
    'lawsuits', coalesce((select jsonb_agg(jsonb_build_object(
        'lawsuit', l.id, 'cnj', l.cnj, 'court', l.court, 'kind', l.kind, 'comarca', l.comarca,
        'case_number', (select c.number from cases.cases c where c.id = l.case_id),
        'done', to_jsonb(coalesce(t.done, '{}'::text[])), 'hearing_at', t.hearing_at)
        order by l.filed_on desc, l.created_at desc)
      from lawsuits.lawsuits l
      join cases.cases c on c.id = l.case_id and c.is_test
      left join test.court_lawsuits t on t.lawsuit_id = l.id
      where l.org_id = f.org and l.status = 'filed' and substr(l.cnj, 10, 4) = '2099'), '[]'::jsonb)) end
  from f
$$;
