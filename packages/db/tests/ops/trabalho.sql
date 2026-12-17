-- What OneJur did for the firm (docs/PLANO.md F7; parity TR-005, TR-049, TR-050), with two firms: every kind counted
-- has its family; an act is recorded with its firm, a test firm's apart; the hourly summary counts what stayed, what a
-- person approved and the tests apart, and an act undone leaves it; the page reads the 12 months with the minutes, the
-- cost of an hour only to who decides, and the month each firm came in (its own); the Hoje's line joins equal acts in a
-- row and says the month's total the page says; only who decides sets the estimates, on the record; nothing crosses
-- firms.
select plan(17);

select tests.two_firms();
select tests.keep('colleague', tests.person('colega.a'));
select tests.member(tests.id('firm_a'), tests.id('colleague'), 'advogado');

select is((select count(*)::int from ref.work_kinds where family is null and kind !~ '^tests[.]'), 0,
  'every kind of OneJur''s work has its family');

select private.record_work('msg.replied', tests.id('firm_a'), null, 'conversation', 'c1');
select private.record_work('msg.replied', tests.id('firm_a'), null, 'conversation', 'c2');
select private.record_work('docs.document_checked', tests.id('firm_a'), null, 'case_document', 'd1');
select private.record_work('docs.document_checked', tests.id('firm_a'), null, 'case_document', 'd2', true);
select private.record_work('msg.replied', tests.id('firm_a'), null, 'conversation', 'c3');
select results_eq($$ select kind, acts, assisted from ops.work_months where org_id = tests.id('firm_a') order by kind $$,
  $$ values ('docs.document_checked'::text, 1, 1), ('msg.replied'::text, 3, 0) $$,
  'the month''s summary moves with each act, before the hourly rollup');
update ops.work_ledger set undone_at = now() where org_id = tests.id('firm_a') and subject_id = 'c3';
insert into core.firm_entitlements (org_id, plan_key, source, limits, test_since)
values (tests.id('firm_b'), 'cortesia', 'courtesy', '{}'::jsonb, now())
on conflict (org_id) do update set test_since = now();
select private.record_work('msg.replied', tests.id('firm_b'), null, 'conversation', 'b1');
select ok((select is_test from ops.work_ledger where org_id = tests.id('firm_b')), 'a test firm''s act is counted apart');

select ok(worker.work_rollup() >= 3, 'the hourly summary is written');
select results_eq($$ select kind, acts, assisted, tests from ops.work_months where org_id = tests.id('firm_a')
                     order by kind $$,
  $$ values ('docs.document_checked'::text, 1, 1, 0), ('msg.replied'::text, 2, 0, 0) $$,
  'what OneJur did alone and stayed, and what a person approved, apart; the act undone left it');

select tests.sign_in(tests.id('person_a'));
select is((select (x -> 'acts' ->> 11)::int from jsonb_array_elements(api.work_page() -> 'kinds') x
           where x ->> 'kind' = 'msg.replied'), 2, 'the page reads the month as the summary counts it');
select is(jsonb_array_length(api.work_page() -> 'months'), 12, 'over the last 12 months');
select is((api.work_page() ->> 'since')::date,
  (select date_trunc('month', created_at at time zone 'America/Sao_Paulo')::date from core.firms
   where id = tests.id('firm_a')),
  'the page says the month the firm came in, before which nothing is counted');
select results_eq($$ select x ->> 'kind', (x ->> 'count')::int from jsonb_array_elements(api.work_timeline(now() - interval '1 day') -> 'lines') x $$,
  $$ values ('docs.document_checked'::text, 2), ('msg.replied'::text, 2) $$,
  'the Hoje joins equal acts in a row, newest first');
select is((api.work_timeline(now() - interval '1 day') ->> 'month_total')::int, 4,
  'and says the month''s total the page says');
select lives_ok($$ select api.work_estimates_save('{"msg.replied": 5}'::jsonb, true, 15000) $$,
  'who decides sets the firm''s minutes and the cost of an hour');
select is((select (x ->> 'firm_minutes')::numeric from jsonb_array_elements(api.work_page() -> 'kinds') x
           where x ->> 'kind' = 'msg.replied'), 5::numeric, 'the firm''s minutes are read');
select is((api.work_page() ->> 'cost_cents')::int, 15000, 'and, by who decides, the cost of an hour');
select tests.sign_out();

select tests.sign_in(tests.id('colleague'));
select is(api.work_page() -> 'cost_cents', 'null'::jsonb, 'another person of the firm never reads the cost');
select throws_ok($$ select api.work_estimates_save('{"msg.replied": 1}'::jsonb, false, null) $$, '42501', 'not_allowed',
  'nor sets the estimates');
select tests.sign_out();

update core.firms set created_at = '2020-03-15 12:00-03' where id = tests.id('firm_b');
select tests.sign_in(tests.id('person_b'));
select is((select sum((x -> 'acts' ->> 11)::int)::int from jsonb_array_elements(api.work_page() -> 'kinds') x), 0,
  'another firm reads nothing of it, and its test acts stay apart');
select is(api.work_page() ->> 'since', '2020-03-01', 'and the month its own firm came in');
select tests.sign_out();

select * from finish();
