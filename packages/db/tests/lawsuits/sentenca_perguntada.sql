-- Whether a decision is the judgment (docs/PLANO.md F6; parity TB-028), with two firms: a decision the rules could not
-- read is asked once; a yes with the result becomes the lawsuit's sentence with its deadlines; a no closes the
-- question; another firm answers nothing.
select plan(8);

select tests.two_firms();
insert into core.firm_areas (org_id, name, source) values (tests.id('firm_a'), 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.sign_in(tests.id('person_a'));
select tests.keep('case_a', (api.open_case(tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "12345678909"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
insert into lawsuits.lawsuits (org_id, case_id, cnj, court, kind, comarca, origin, status)
values (tests.id('firm_a'), tests.id('case_a'), '00000018820998090001', 'TJGO', 'juizado', 'Anápolis', 'import', 'filed')
returning tests.keep('lawsuit', id);
insert into lawsuits.publications (org_id, hash, court, cnj, available_on, kind, body, lawsuit_id, case_id, category,
  triaged_by, read_status)
values (tests.id('firm_a'), 'sen-1', 'TJGO', '00000018820998090001', current_date, 'Intimação', 'Vistos. Decido.',
  tests.id('lawsuit'), tests.id('case_a'), 'decisao', 'platform', 'read')
returning tests.keep('pub', id);

select is(worker.judgment_ask(tests.id('pub')), true, 'a decision the rules could not read is asked');
select is((select count(*)::int from ops.attention where kind = 'lawsuits.judgment_unclear'
            and subject_id = tests.id('pub')::text), 1, 'of the firm');
select tests.sign_in(tests.id('person_b'));
select throws_ok($$ select api.publication_judgment(tests.id('pub'), true, 'procedente') $$, 'P0002',
  'publication_not_found', 'another firm answers nothing');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.publication_judgment(tests.id('pub'), true, null) $$, '22023', 'judgment_result',
  'a yes says what it gave');
select lives_ok($$ select api.publication_judgment(tests.id('pub'), true, 'parcial') $$, 'the person says it is');
select tests.sign_out();
select results_eq($$ select kind, result, by_platform from lawsuits.facts where publication_id = tests.id('pub') $$,
  $$ values ('sentenca', 'parcial', false) $$, 'the sentence is a fact of the lawsuit, said as the person''s');
select is((select count(*)::int from lawsuits.deadlines where publication_id = tests.id('pub')), 2,
  'with the deadlines a sentence opens');
select is(worker.judgment_ask(tests.id('pub')), false, 'and is never asked again');

select * from finish();
