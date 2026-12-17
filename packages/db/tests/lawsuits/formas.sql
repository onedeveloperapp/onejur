-- The ways to file, the batch and the test court (docs/PLANO.md F6, prontos 1 and 3; parity TB-087, TB-089, TB-105),
-- with two firms: who decides says the ways; a lawyer chooses one a court's screen offers, never OneJur's browser where
-- the login asks the certificate; a test firm's cases go to the test court whatever the choice; the lawyer approves a
-- batch of the ready packages they sign; the operator makes the test court's link; the test court receives the package,
-- gives a number of 2099 that is valid, and the lawsuit is filed; its steps become publications OneJur reads.
select plan(19);

select tests.two_firms();
select tests.operator();
insert into core.firm_areas (org_id, name, source) values (tests.id('firm_a'), 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));

select tests.sign_in(tests.id('person_a'));
select lives_ok($$ select api.set_firm_filing_ways(array['extension', 'browser'], true) $$, 'who decides says the ways');
select lives_ok($$ select api.set_my_filing_way('TJGO', 'projudi', 'browser', true) $$,
  'a lawyer chooses OneJur''s browser where the screen offers it');
select throws_ok($$ select api.set_my_filing_way('TJRJ', 'pje', 'browser') $$, '22023', 'way_not_here',
  'never where the login asks the certificate');
select tests.sign_out();
select is(private.filing_way_of(tests.id('person_a'), tests.id('firm_a'), 'TJGO:projudi'), 'browser',
  'the way in force is the lawyer''s');

-- The firm becomes a test firm: its cases go to the test court.
insert into core.firm_entitlements (org_id, plan_key, source, limits, test_since)
values (tests.id('firm_a'), 'cortesia', 'founding', '{}'::jsonb, now())
on conflict (org_id) do update set test_since = now();
select is(private.filing_way_of(tests.id('person_a'), tests.id('firm_a'), 'TJGO:projudi'), 'test_court',
  'a test case never goes to a real court''s screen');
select tests.sign_in(tests.id('person_a'));
select tests.keep('case_a', (api.open_case(tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "12345678909"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
insert into lawsuits.lawsuits (org_id, case_id, court, kind, comarca, origin, status, confirmed_at)
values (tests.id('firm_a'), tests.id('case_a'), 'TJGO', 'juizado', 'Anápolis', 'plan', 'planned', now())
returning tests.keep('lawsuit', id);
insert into lawsuits.lawyers (lawsuit_id, org_id, user_id) values (tests.id('lawsuit'), tests.id('firm_a'), tests.id('person_a'));
insert into filing.packages (org_id, lawsuit_id, case_id, system, status, built_for, hold_rule, built_at)
values (tests.id('firm_a'), tests.id('lawsuit'), tests.id('case_a'), 'projudi', 'built', 'x', 'protocolo-segura-v1', now())
returning tests.keep('package', id);

select tests.sign_in(tests.id('person_a'));
select is((api.filing_queue() #>> '{systems,0,ready}')::int, 1, 'the queue counts the ready package');
select is((api.filing_queue() #>> '{systems,0,learning}')::boolean, false,
  'the test court learns no screen, so the batch never stops at a summary');
select is((api.filing_queue() #>> '{systems,0,receipt}')::int, 0, 'nothing filed waits for its receipt yet');
select is((api.filing_queue() ->> 'unplaced')::int, 0, 'a lawsuit whose court''s system is known waits for nobody');
select tests.keep('batch', api.batch_approve('TJGO', 'projudi', array[tests.id('package')]));
select throws_ok($$ select api.batch_approve('TJGO', 'projudi', array[tests.id('package')]) $$, '22023',
  'batch_not_ready', 'a package already in a batch is never approved twice');
select tests.sign_out();
select results_eq($$ select b.way, s.channel, s.state from filing.batches b join filing.submissions s on s.batch_id = b.id
                     where b.id = tests.id('batch') $$,
  $$ values ('test_court', 'test_court', 'reserved') $$, 'the batch waits at the test court');

select tests.as_operator();
select set_config('tests.link', admin.test_court_link(tests.id('firm_a')), true);
select tests.sign_out();
select is(jsonb_array_length(test.court_view(current_setting('tests.link')) -> 'waiting'), 1,
  'the test court''s link shows what waits for it');
select is(test.court_view('um-token-que-nao-abre') ->> 'found', 'false', 'a token that opens nothing shows nothing');
select tests.keep('submission', (select id from filing.submissions where batch_id = tests.id('batch')));
select set_config('tests.number', test.court_receive(current_setting('tests.link'), tests.id('submission')), true);
select ok(private.cnj_ok(current_setting('tests.number')) and substr(current_setting('tests.number'), 10, 4) = '2099'
  and substr(current_setting('tests.number'), 14, 3) = '809', 'the test court gives a valid number of 2099 of the TJGO');
select results_eq($$ select l.status, l.cnj = current_setting('tests.number'), s.state, b.status
                     from lawsuits.lawsuits l join filing.submissions s on s.lawsuit_id = l.id
                     join filing.batches b on b.id = s.batch_id where l.id = tests.id('lawsuit') $$,
  $$ values ('filed', true, 'filed', 'done') $$, 'the lawsuit is filed and the batch is done');
select is(test.court_step(current_setting('tests.link'), tests.id('lawsuit'), 'distribuicao'), 'distribuicao',
  'a step of the court');
select is((select origin from lawsuits.publications where lawsuit_id = tests.id('lawsuit')), 'test',
  'becomes a publication OneJur reads');
select lives_ok($$ select test.court_step(current_setting('tests.link'), tests.id('lawsuit'), 'audiencia') $$,
  'a hearing ten minutes ahead');
select throws_ok($$ select test.court_step(current_setting('tests.link'), tests.id('lawsuit'), 'audiencia_realizada') $$,
  '22023', 'hearing_later', 'held only after its time');
