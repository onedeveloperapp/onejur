-- What each lawsuit came to (docs/PLANO.md F6; parity TB-063 to TB-066, TB-069), with two firms: a publication
-- triaged as a decision is read for its outcome by the worker; its facts are kept as OneJur's, or wait for a person
-- where the firm keeps them; a fact is corrected with why, never deleted; once every lawsuit of a case was archived for
-- good OneJur closes the case as its own, opened again with a click; nothing crosses firms.
select plan(15);

select tests.two_firms();
insert into core.firm_areas (org_id, name, source) values (tests.id('firm_a'), 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.sign_in(tests.id('person_a'));
select tests.keep('case_a', (api.open_case(tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "12345678909"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
insert into lawsuits.lawsuits (org_id, case_id, cnj, court, kind, comarca, origin, status)
values (tests.id('firm_a'), tests.id('case_a'), '00000018820998090001', 'TJGO', 'juizado', 'Anápolis', 'filing', 'filed')
returning tests.keep('lawsuit', id);
update cases.cases set stage = 'filed' where id = tests.id('case_a');
insert into lawsuits.publications (org_id, hash, court, cnj, available_on, kind, document_type, body, lawsuit_id,
  case_id, read_status)
values (tests.id('firm_a'), 'hash-sent', 'TJGO', '00000018820998090001', current_date, 'Intimação', 'Sentença',
  'Ante o exposto, JULGO PROCEDENTE o pedido para condenar a ré ao pagamento de R$ 5.000,00 a título de danos morais.',
  tests.id('lawsuit'), tests.id('case_a'), 'reading')
returning tests.keep('pub', id);

select is(worker.publication_read_save(tests.id('pub'), jsonb_build_object(
  'triage', jsonb_build_object('categoria', 'decisao', 'certeza', 'alta', 'resumo', 'Sentença', 'urgente', false),
  'runs', '[]'::jsonb)), 'triaged', 'a decision is triaged');
select is((select count(*)::int from ops.jobs where kind = 'lawsuits.outcome_read' and key = tests.id('pub')::text), 1,
  'and its outcome is read by the worker');
select is(worker.outcome_target(tests.id('pub')) ->> 'document_type', 'Sentença', 'with the court''s words');
select is(worker.outcome_saved(tests.id('pub'), '[{"kind": "sentenca", "result": "procedente", "cents": 500000,
  "words": "JULGO PROCEDENTE o pedido"}]'::jsonb, 'resultado-v1'), 1, 'one fact read');
select results_eq($$ select kind, result, cents, status, by_platform from lawsuits.facts where lawsuit_id = tests.id('lawsuit') $$,
  $$ values ('sentenca', 'procedente', 500000::bigint, 'kept', true) $$, 'kept as OneJur''s where the firm lets it');
select is(worker.outcome_saved(tests.id('pub'), '[{"kind": "sentenca"}]'::jsonb, 'resultado-v1'), 0,
  'a publication is read once');
select is(worker.outcome_target(tests.id('pub')), null, 'and is not a target any more');

select tests.sign_in(tests.id('person_a'));
select api.set_autonomy('record_outcome', 'approval');
select tests.sign_out();
insert into lawsuits.publications (org_id, hash, court, cnj, available_on, kind, body, lawsuit_id, case_id, category,
  triaged_by, read_status)
values (tests.id('firm_a'), 'hash-arq', 'TJGO', '00000018820998090001', current_date, 'Intimação',
  'Arquivem-se definitivamente os autos.', tests.id('lawsuit'), tests.id('case_a'), 'ciencia', 'platform', 'read')
returning tests.keep('pub2', id);
select is(worker.outcome_saved(tests.id('pub2'), '[{"kind": "arquivamento"}]'::jsonb, 'resultado-v1'), 1,
  'an archiving read');
select is((select status from lawsuits.facts where publication_id = tests.id('pub2')), 'to_confirm',
  'waits for a person where the firm keeps it');
select is((select count(*)::int from ops.attention where kind = 'lawsuits.outcome_fact'
            and subject_id = tests.id('pub2')::text), 1, 'and the firm is asked');

select tests.keep('fact2', (select id from lawsuits.facts where publication_id = tests.id('pub2')));
select tests.sign_in(tests.id('person_b'));
select throws_ok($$ select api.fact_decide(tests.id('fact2'), 'confirm', null) $$, 'P0002',
  'fact_not_found', 'another firm reaches no fact');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.fact_decide(tests.id('fact2'), 'correct', '') $$, '22023', 'correct_reason',
  'a correction says why');
select api.fact_decide(tests.id('fact2'), 'confirm', null);
select tests.sign_out();
select results_eq($$ select stage::text, closed_by_platform_at is not null from cases.cases where id = tests.id('case_a') $$,
  $$ values ('closed', true) $$, 'the last lawsuit archived for good, OneJur closes the case as its own');
select is((select count(*)::int from ops.attention where kind = 'lawsuits.outcome_fact'), 0,
  'nothing waits any more');

select tests.sign_in(tests.id('person_a'));
select api.case_reopen(tests.id('case_a'));
select tests.sign_out();
select results_eq($$ select stage::text, closed_by_platform_at is null from cases.cases where id = tests.id('case_a') $$,
  $$ values ('filed', true) $$, 'opened again with a click');

select * from finish();
