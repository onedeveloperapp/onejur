-- The attendant's test phone (docs/PLANO.md F4; parity AT-038), with two firms: who manages the firm or a sócio writes
-- as a new contact or as the client of an open case; the answer is asked of the worker, one at a time, at most
-- attendant_tests_per_hour an hour; the worker reads the firm as the turn does and writes only the test's row; nothing
-- else is written (no message, no case, no approval); the test is read by its own person alone; nothing crosses firms.
select plan(16);

select tests.two_firms();
select tests.keep('person_c', tests.person('pessoa.c'));
select tests.member(tests.id('firm_a'), tests.id('person_c'), 'advogado');
insert into core.firm_areas (org_id, law_area, name, source) values (tests.id('firm_a'), 'consumidor', 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.sign_in(tests.id('person_a'));
select tests.keep('case_a', (api.open_case(tests.id('area_a'), '{"full_name": "Maria da Silva Teste"}'::jsonb, null,
  null) ->> 'case')::uuid);

select is(api.attendant_test_cases() #>> '{0,client}', 'Maria', 'the open cases a test may be written as the client of');
select tests.keep('test', api.attendant_test_say(null, 'Oi, fui cobrado duas vezes.', null));
select results_eq($$ select status, jsonb_array_length(messages), case_id is null from msg.attendant_tests $$,
  $$ values ('waiting', 1, true) $$, 'a new contact''s test waits for the answer');
select throws_ok($$ select api.attendant_test_say(tests.id('test'), 'Oi de novo', null) $$, '55000', 'test_waiting',
  'one answer waits at a time');
select tests.sign_out();
select is((select count(*)::int from ops.jobs where kind = 'msg.attendant_test' and key = tests.id('test')::text), 1,
  'asked of the worker');
select is(worker.attendant_test_target(tests.id('test')) ->> 'firm', 'Escritório de Teste A',
  'the worker reads the firm as the turn does');
select is(worker.attendant_test_target(tests.id('test')) #>> '{areas,0,nome}', 'Consumidor', 'with its areas');
select is(worker.attendant_test_done(tests.id('test'), 'Sinto muito. Vou abrir o seu caso.', null,
  '{"acts": "open_case", "area": "Consumidor"}', null), true, 'the answer is written');
select results_eq($$ select status, messages -> 1 ->> 'texto', outcome ->> 'acts' from msg.attendant_tests $$,
  $$ values ('done', 'Sinto muito. Vou abrir o seu caso.', 'open_case') $$, 'with what the attendant would do');
select results_eq($$ select (select count(*)::int from msg.messages), (select count(*)::int from cases.cases),
                            (select count(*)::int from ai.approvals) $$,
  $$ values (0, 1, 0) $$, 'and nothing else: no message, no case opened, no approval');

-- ---------- As the client of a case ----------

select tests.sign_in(tests.id('person_a'));
select tests.keep('as_client', api.attendant_test_say(null, 'Como está o meu caso?', tests.id('case_a')));
select tests.sign_out();
select is(worker.attendant_test_target(tests.id('as_client')) #>> '{person,first_name}', 'Maria',
  'as the client of a case, the attendant reads the case''s client');

-- ---------- The limit, who may, who reads ----------

update ref.settings set value = '1'::jsonb where key = 'attendant_tests_per_hour';
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.attendant_test_say(tests.id('test'), 'Mais uma', null) $$, '54000', 'test_limit',
  'at most attendant_tests_per_hour an hour');
select tests.sign_out();

select tests.sign_in(tests.id('person_c'));
select throws_ok($$ select api.attendant_test_say(null, 'Oi', null) $$, '42501', 'not_allowed',
  'a lawyer who does not manage the firm does not test');
select is((select count(*)::int from msg.attendant_tests), 0, 'nor reads another person''s test');
select is(api.attendant_test_cases(), '[]'::jsonb, 'nor the cases offered to test');
select tests.sign_out();

select tests.sign_in(tests.id('person_b'));
select is((select count(*)::int from msg.attendant_tests), 0, 'another firm reads nothing');
select throws_ok($$ select api.attendant_test_say(tests.id('test'), 'Oi', null) $$, 'P0002', 'test_not_found',
  'nor writes on it');
select tests.sign_out();

select * from finish();
