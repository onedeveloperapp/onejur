-- The lawsuits the DJEN already shows that no case has (docs/PLANO.md F6; parity TB-033), with two firms: counted once
-- by number, with each side as the DJEN names it; a number some case has is left out; for who works the firm's
-- lawsuits, of their own firm.
select plan(5);

select tests.two_firms();
insert into lawsuits.publications (org_id, hash, court, cnj, available_on, kind, body, parties)
values (tests.id('firm_a'), 'imp-1', 'TJGO', '00000018820998090001', current_date - 5, 'Intimação', 'Despacho',
        '[{"name": "Maria da Silva Teste", "side": "active"}, {"name": "Empresa Ré de Teste Ltda", "side": "passive"}]'),
       (tests.id('firm_a'), 'imp-2', 'TJGO', '00000018820998090001', current_date - 1, 'Intimação', 'Decisão', '[]'),
       (tests.id('firm_a'), 'imp-3', 'TJGO', '00000027720998090001', current_date - 2, 'Intimação', 'Despacho', '[]'),
       (tests.id('firm_b'), 'imp-4', 'TJGO', '00000036620998090001', current_date - 2, 'Intimação', 'Despacho', '[]');
insert into core.firm_areas (org_id, name, source) values (tests.id('firm_a'), 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.sign_in(tests.id('person_a'));
select tests.keep('case_a', (api.open_case(tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "12345678909"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
insert into lawsuits.lawsuits (org_id, case_id, cnj, court, kind, origin, status)
values (tests.id('firm_a'), tests.id('case_a'), '00000027720998090001', 'TJGO', 'juizado', 'import', 'filed');

select tests.sign_in(tests.id('person_a'));
select is((api.firm_djen_lawsuits() ->> 'count')::int, 1, 'each number once, and a number some case has is left out');
select is(api.firm_djen_lawsuits() -> 'rows' -> 0 ->> 'publications', '2', 'with how many publications');
select is(api.firm_djen_lawsuits() -> 'rows' -> 0 -> 'passive' ->> 0, 'Empresa Ré de Teste Ltda', 'and each side');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is((api.firm_djen_lawsuits() ->> 'count')::int, 1, 'another firm sees only its own');
select is(api.firm_djen_lawsuits() -> 'rows' -> 0 ->> 'cnj', '00000036620998090001', 'its own number');
select tests.sign_out();

select * from finish();
