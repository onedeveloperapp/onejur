-- What a judgment is worth and the ways after it (docs/PLANO.md F6; parity TB-067, TB-068), with two firms: the rates
-- are the platform's; a final judgment with a value is updated and says the next step against its deposit; after a
-- sentence the ways the rule opens wait for the lawyer, who decides only one that is open; nothing crosses firms.
select plan(10);

select tests.two_firms();
insert into core.firm_areas (org_id, name, source) values (tests.id('firm_a'), 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.sign_in(tests.id('person_a'));
select tests.keep('case_a', (api.open_case(tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "12345678909"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
insert into lawsuits.lawsuits (org_id, case_id, cnj, court, kind, comarca, origin, status, filed_on)
values (tests.id('firm_a'), tests.id('case_a'), '00000018820998090001', 'TJGO', 'juizado', 'Anápolis', 'import', 'filed',
        '2099-01-05')
returning tests.keep('lawsuit', id);
insert into lawsuits.lawyers (lawsuit_id, org_id, user_id) values (tests.id('lawsuit'), tests.id('firm_a'), tests.id('person_a'));

select is(worker.index_rates_saved('ipca', '{"2099-01": 0.4, "2099-02": 0.5, "x": 1}'::jsonb), 2,
  'the Banco Central''s months are kept, nothing else');
select is(worker.amount_target(tests.id('lawsuit')), null, 'a lawsuit with no final judgment has no amount');
insert into lawsuits.facts (org_id, lawsuit_id, case_id, kind, result, cents, rule)
values (tests.id('firm_a'), tests.id('lawsuit'), tests.id('case_a'), 'sentenca', 'procedente', 500000, 'resultado-v1')
returning tests.keep('sentence', id);
insert into lawsuits.facts (org_id, lawsuit_id, case_id, kind, rule)
values (tests.id('firm_a'), tests.id('lawsuit'), tests.id('case_a'), 'transito', 'resultado-v1');
select is((worker.amount_target(tests.id('lawsuit')) ->> 'principal')::int, 500000, 'a final judgment is updated');
select is(worker.amount_saved(tests.id('lawsuit'), '{"principal": 500000, "correctionFrom": "2099-01-10",
  "interestFrom": "2099-01-05", "until": "2099-03-01", "corrected": 505000, "interest": 10000, "total": 515000,
  "deposited": 0, "short": 0, "fine": 51500, "step": "cumprimento", "missing": [], "rule": "atualizacao-v1"}'::jsonb),
  'cumprimento', 'with the next step');
select is((select count(*)::int from ops.attention where kind = 'lawsuits.amount_step'
            and subject_id = tests.id('lawsuit')::text), 1, 'which waits for the lawyer');

select is(worker.paths_target(tests.id('lawsuit')) ->> 'stage', 'sentenca', 'after the sentence, its ways');
select tests.keep('path', worker.paths_saved(tests.id('sentence'),
  '[{"option": "aceitar", "grounds": [], "costs": null}, {"option": "recurso_inominado", "grounds": [], "costs": null}]',
  'aceitar', 'caminhos-v2'));
select tests.sign_in(tests.id('person_b'));
select throws_ok($$ select api.judgment_path_decide(tests.id('path'), 'aceitar') $$, 'P0002', 'path_not_found',
  'another firm decides nothing');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.judgment_path_decide(tests.id('path'), 'apelacao') $$, '22023', 'path_not_open',
  'a way the rule did not open is refused');
select lives_ok($$ select api.judgment_path_decide(tests.id('path'), 'aceitar') $$, 'the lawyer decides');
select tests.sign_out();
select is((select count(*)::int from ops.attention where kind = 'lawsuits.judgment_path'), 0, 'and nothing waits');

select * from finish();
