-- The planned lawsuit of a case (docs/PLANO.md F6, PROC1; parity TB-016), with two firms: the worker reads what it
-- plans from (the claimants, the minimum wage, the ceiling, the state courts, the comarcas of the claimants' states,
-- the signers); the plan is kept once, with its claimants and the firm's signers, confirmed where the firm lets OneJur
-- plan alone, waiting for a person where it left something to check or the firm asked; a person edits and confirms it;
-- a filed lawsuit needs its number; nothing crosses firms.
select plan(25);

select tests.two_firms();
insert into core.firm_areas (org_id, name, source) values (tests.id('firm_a'), 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.sign_in(tests.id('person_a'));
select tests.keep('case_a', (api.open_case(tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "12345678909"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
select tests.keep('party_a', (select id from cases.parties where case_id = tests.id('case_a')));
update core.people set city = 'Anápolis', uf = 'GO', birth_date = '1960-05-01'
where id = (select person_id from cases.parties where id = tests.id('party_a'));
insert into core.bar_registrations (user_id, uf, number) values (tests.id('person_a'), 'GO', '12345');
insert into core.firm_signers (org_id, user_id) values (tests.id('firm_a'), tests.id('person_a'));

select results_eq($$ select t #>> '{claimants,0,city}', (t ->> 'minimum_wage_cents')::int > 0, (t ->> 'ceiling')::int,
                            t ->> 'has_lawsuit', t ->> 'mode', jsonb_array_length(t -> 'signers')
                     from worker.lawsuit_plan_target(tests.id('case_a')) t $$,
  $$ values ('Anápolis', true, 40, 'false', 'auto', 1) $$,
  'the worker reads the claimants, the minimum wage, the ceiling and the signers');
select ok((select bool_or(c ->> 'comarca' = 'Anápolis') from jsonb_array_elements(
  worker.lawsuit_plan_target(tests.id('case_a')) -> 'comarcas') c), 'and the comarcas of the claimants'' state');

create function pg_temp.plan(p_party uuid, p_check jsonb default '[]'::jsonb) returns jsonb language sql as $$
  select jsonb_build_object('rule', 'processo-planejado-v1', 'family', 'single', 'ceilingCents', 6484000,
    'lawsuits', jsonb_build_array(jsonb_build_object('kind', 'juizado', 'court', 'TJGO', 'comarca', 'Anápolis',
      'forum', jsonb_build_object('basis', 'domicile', 'city', 'Anápolis', 'uf', 'GO'), 'toCheck', p_check,
      'claimants', jsonb_build_array(jsonb_build_object('partyId', p_party, 'reason', 'adult', 'priority', true,
        'claimCents', null)))))
$$;

select is(worker.lawsuit_plan_save(tests.id('case_a'), pg_temp.plan(tests.id('party_a'))), 1, 'the plan is kept');
select is(worker.lawsuit_plan_save(tests.id('case_a'), pg_temp.plan(tests.id('party_a'))), 0, 'once');
select tests.keep('lawsuit', (select id from lawsuits.lawsuits where case_id = tests.id('case_a')));
select results_eq($$ select status, cnj, court, comarca, kind, origin, confirmed_at is not null
                     from lawsuits.lawsuits where id = tests.id('lawsuit') $$,
  $$ values ('planned', null::text, 'TJGO', 'Anápolis', 'juizado', 'plan', true) $$,
  'planned, with no number yet, confirmed where the firm lets OneJur plan alone');
select results_eq($$ select (select count(*)::int from lawsuits.claimants where lawsuit_id = tests.id('lawsuit')
                               and priority),
                            (select count(*)::int from lawsuits.lawyers where lawsuit_id = tests.id('lawsuit')) $$,
  $$ values (1, 1) $$, 'with its claimant, asking priority, and the firm''s signer');
select is((select count(*)::int from ops.attention where kind = 'lawsuits.plan_check'), 0,
  'nothing to check, nothing waits');
select is((select count(*)::int from ops.work_ledger where kind = 'lawsuits.planned'), 1, 'on the record of OneJur''s work');

-- A plan that left the comarca to check waits for a person, and so does every plan where the firm asked.
delete from lawsuits.lawsuits where case_id = tests.id('case_a');
insert into ai.firm_autonomy (org_id, decision, mode) values (tests.id('firm_a'), 'create_lawsuits', 'approval');
select worker.lawsuit_plan_save(tests.id('case_a'), pg_temp.plan(tests.id('party_a'), '["comarca_unknown"]'::jsonb));
select tests.keep('lawsuit2', (select id from lawsuits.lawsuits where case_id = tests.id('case_a')));
select results_eq($$ select confirmed_at, (select count(*)::int from ops.attention where kind = 'lawsuits.plan_check'
                                              and subject_id = tests.id('lawsuit2')::text)
                     from lawsuits.lawsuits where id = tests.id('lawsuit2') $$,
  $$ values (null::timestamptz, 1) $$, 'a plan to check waits for a person');

select tests.sign_in(tests.id('person_a'));
select is(api.lawsuit_save(tests.id('lawsuit2'), jsonb_build_object('comarca', 'Anápolis', 'unit',
  '1º Juizado Especial Cível', 'opponent_name', 'Empresa Exemplo Ltda.', 'opponent_doc', '11.222.333/0001-81',
  'subject', 'Cobrança indevida', 'claimants', jsonb_build_array(jsonb_build_object('party_id', tests.id('party_a'),
  'claim_cents', 1000000, 'free_justice', true)))), tests.id('lawsuit2'), 'a person edits it');
select results_eq($$ select unit, opponent_doc, subject, confirmed_by from lawsuits.lawsuits where id = tests.id('lawsuit2') $$,
  $$ values ('1º Juizado Especial Cível', '11222333000181', 'Cobrança indevida', tests.id('person_a')) $$,
  'with the opposing party''s CNPJ in digits, confirmed by them');
select results_eq($$ select claim_cents, free_justice from lawsuits.claimants where lawsuit_id = tests.id('lawsuit2') $$,
  $$ values (1000000::bigint, true) $$, 'each claimant''s value and free justice');
select is((select count(*)::int from ops.attention where kind = 'lawsuits.plan_check'), 0, 'the line to check closes');
select is(jsonb_array_length(api.case_lawsuits(tests.id('case_a')) -> 'lawsuits'), 1, 'the case reads its lawsuit');

-- Several opposing parties (0153): the first in its columns, the others in order; a blank row goes; with more than
-- one, each needs its name; at most ten.
select is(api.lawsuit_save(tests.id('lawsuit2'), jsonb_build_object('comarca', 'Anápolis', 'opponents',
  jsonb_build_array(jsonb_build_object('name', 'Empresa Exemplo Ltda.', 'doc', '11.222.333/0001-81'),
                    jsonb_build_object('name', '  Agência   Exemplo Ltda. ', 'doc', '11.444.777/0001-61'),
                    jsonb_build_object('name', '', 'doc', ''),
                    jsonb_build_object('name', 'Paulo Teste', 'doc', '123.456.789-09')))),
  tests.id('lawsuit2'), 'a lawsuit takes several opposing parties');
select results_eq($$ select opponent_name, opponent_doc, other_opponents from lawsuits.lawsuits
                     where id = tests.id('lawsuit2') $$,
  $$ values ('Empresa Exemplo Ltda.', '11222333000181', '[{"name": "Agência Exemplo Ltda.", "doc": "11444777000161"},
                                                          {"name": "Paulo Teste", "doc": "12345678909"}]'::jsonb) $$,
  'the first in its columns, the others in order, the blank one gone');
select is(api.case_lawsuits(tests.id('case_a')) #> '{lawsuits,0,opponents}',
  '[{"name": "Empresa Exemplo Ltda.", "doc": "11222333000181"}, {"name": "Agência Exemplo Ltda.", "doc": "11444777000161"},
    {"name": "Paulo Teste", "doc": "12345678909"}]'::jsonb, 'the case reads every one, in order');
select throws_ok($$ select api.lawsuit_save(tests.id('lawsuit2'), jsonb_build_object('opponents', jsonb_build_array(
  jsonb_build_object('name', 'Empresa Exemplo Ltda.'), jsonb_build_object('doc', '12345678909')))) $$,
  '22023', 'lawsuit_opponent_name', 'with several, each needs its name');
select throws_ok($$ select api.lawsuit_save(tests.id('lawsuit2'), jsonb_build_object('opponents',
  (select jsonb_agg(jsonb_build_object('name', 'Parte ' || g)) from generate_series(1, 11) g))) $$,
  '22023', 'lawsuit_opponents', 'at most ten');
select throws_ok($$ select api.lawsuit_save(tests.id('lawsuit2'), jsonb_build_object('opponents', jsonb_build_array(
  jsonb_build_object('name', 'Empresa Exemplo Ltda.'), jsonb_build_object('name', 'Outra', 'doc', '123')))) $$,
  '22023', 'lawsuit_opponent_doc', 'each document a CPF or a CNPJ');
-- The form of one opposing party still saves, and leaves no other.
select api.lawsuit_save(tests.id('lawsuit2'), jsonb_build_object('comarca', 'Anápolis', 'opponent_name',
  'Empresa Exemplo Ltda.', 'opponent_doc', '11222333000181'));
select results_eq($$ select opponent_name, other_opponents from lawsuits.lawsuits where id = tests.id('lawsuit2') $$,
  $$ values ('Empresa Exemplo Ltda.', '[]'::jsonb) $$, 'one opposing party leaves the others empty');
select tests.sign_out();

-- Another opposing party asks for the filing package again; the table refuses others with no first.
select set_config('tests.fingerprint', private.lawsuit_fingerprint(tests.id('lawsuit2')), true);
update lawsuits.lawsuits set other_opponents = '[{"name": "Outra Ré Ltda.", "doc": null}]'
where id = tests.id('lawsuit2');
select isnt(private.lawsuit_fingerprint(tests.id('lawsuit2')), current_setting('tests.fingerprint'),
  'another opposing party changes what the package is built for');

select tests.sign_in(tests.id('person_b'));
select is(api.case_lawsuits(tests.id('case_a')), null, 'another firm reads nothing of it');
select tests.sign_out();

select throws_ok($$ update lawsuits.lawsuits set status = 'filed' where id = tests.id('lawsuit2') $$, '23514', null,
  'a filed lawsuit needs its number');
select throws_ok($$ update lawsuits.lawsuits set opponent_name = null, opponent_doc = null
                    where id = tests.id('lawsuit2') $$, '23514', null,
  'the other opposing parties never stand without the first');
