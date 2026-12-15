-- What the test court's bank would show of a test firm's test cases (parity FI-087, TB-105), for its page to hand a
-- statement the books import: each alvará of a test lawsuit as the court's money coming in (its memo with the words the
-- books read as a client's money and the lawsuit's number), each client's part owed or passed on as the firm's Pix out
-- with the client's name, and each bill open within three days as paid or received on its day. Invented people only:
-- a test case is never a real one. Null for a link that opens nothing. Called by the app's server role.
create or replace function test.court_statement(p_token text) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with f as (select test.court_firm(p_token) as org)
  select case when f.org is null then null else jsonb_build_object(
    'firm', (select x.name from core.firms x where x.id = f.org),
    'releases', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'cents', coalesce(a.received_cents, a.cents),
               'on', coalesce(a.received_on, (a.created_at at time zone 'America/Sao_Paulo')::date + 1), 'cnj', l.cnj)
             order by a.created_at, a.id)
      from lawsuits.facts a
      join cases.cases c on c.id = a.case_id and c.is_test
      join lawsuits.lawsuits l on l.id = a.lawsuit_id
      where a.org_id = f.org and a.kind = 'alvara' and a.status <> 'corrected'
        and coalesce(a.received_cents, a.cents, 0) > 0), '[]'::jsonb),
    'transfers', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'cents', s.payable_cents,
               'on', coalesce(s.paid_on, s.due_on), 'name', p.full_name)
             order by s.due_on, s.id)
      from fin.shares s
      join cases.cases c on c.id = s.case_id and c.is_test
      left join core.people p on p.id = s.person_id
      where s.org_id = f.org and s.status in ('owed', 'paid') and s.payable_cents > 0), '[]'::jsonb),
    'bills', coalesce((
      select jsonb_agg(jsonb_build_object('id', b.id, 'direction', b.direction, 'cents', b.cents - b.paid_cents,
               'on', b.due_on, 'counterparty', b.counterparty) order by b.due_on, b.id)
      from (select * from fin.bills x
            where x.org_id = f.org and x.status = 'open' and x.cents > x.paid_cents
              and x.due_on <= (now() at time zone 'America/Sao_Paulo')::date + 3
            order by x.due_on limit 30) b), '[]'::jsonb)) end
  from f
$$;
