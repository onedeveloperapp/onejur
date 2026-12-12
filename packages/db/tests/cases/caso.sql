-- The case and its people (docs/PLANO.md F3; parity CA-001, CA-002, CA-007, CA-008, CA-017), with two firms: a person
-- of the firm opens a case by hand in one of its areas, a module's only once the firm has the module; the person is
-- taken by the CPF the firm already has, what came filling only what they lack; the numbering per firm; what OneJur
-- read marked only where a document of the firm gave the value; the case's top, the list and its counts read the
-- state the worker stored; the state saved only when newer and different; the net enqueues what has no state; and
-- nothing across firms.
select plan(51);

select tests.two_firms();
select tests.keep('lawyer_a', tests.person('advogada.a'));
select tests.member(tests.id('firm_a'), tests.id('lawyer_a'), 'advogado');
insert into core.firm_areas (org_id, law_area, name, source)
values (tests.id('firm_a'), 'consumidor', 'Consumidor', 'person'),
       (tests.id('firm_a'), 'passageiro', 'Direito do Passageiro', 'module'),
       (tests.id('firm_b'), 'consumidor', 'Consumidor', 'person');
select tests.keep('consumo_a', (select id from core.firm_areas where org_id = tests.id('firm_a') and law_area = 'consumidor'));
select tests.keep('modulo_a', (select id from core.firm_areas where org_id = tests.id('firm_a') and law_area = 'passageiro'));
select tests.keep('consumo_b', (select id from core.firm_areas where org_id = tests.id('firm_b') and law_area = 'consumidor'));

create function pg_temp.file(p_firm uuid) returns uuid
language plpgsql as $$
declare
  v uuid := gen_random_uuid();
begin
  insert into docs.files (id, org_id, bucket, path, purpose, name, mime, bytes, sha256, state, measured_at, finished_at)
  values (v, p_firm, 'firm-files', 'org/' || p_firm || '/reading/' || v, 'reading', 'documento', 'application/pdf',
    1000, repeat('a', 64), 'stored', now(), now());
  return v;
end
$$;
select tests.keep('doc_a', pg_temp.file(tests.id('firm_a')));
select tests.keep('doc_b', pg_temp.file(tests.id('firm_b')));

-- ---------- Opening ----------

select tests.sign_in(tests.id('lawyer_a'));
select throws_ok(format('select api.open_case(%L, %L, null, null)', tests.id('consumo_b'), '{"full_name": "Maria Teste"}'),
  'P0002', 'area_not_found', 'an area of another firm is none');
select throws_ok(format('select api.open_case(%L, %L, null, null)', tests.id('modulo_a'), '{"full_name": "Maria Teste"}'),
  '42501', 'module_not_given', 'a module''s area waits for the module');
select throws_ok(format('select api.open_case(%L, %L, null, null)', tests.id('consumo_a'), '{"full_name": "Ma"}'),
  '22023', 'person_name_invalid', 'a name that is none');
select throws_ok(format('select api.open_case(%L, %L, null, null)', tests.id('consumo_a'),
  '{"full_name": "Maria Teste", "cpf": "123.456.789-00"}'), '22023', 'cpf_invalid', 'a CPF whose digits do not check');
select throws_ok(format('select api.open_case(%L, %L, null, null)', tests.id('consumo_a'),
  '{"full_name": "Maria Teste", "birth_date": "2999-01-01"}'), '22023', 'birth_date_invalid', 'a birth in the future');
select throws_ok(format('select api.open_case(%L, %L, null, %L)', tests.id('consumo_a'), '{"full_name": "Maria Teste"}',
  repeat('a', 2001)), '22023', 'note_too_long', 'a note past its length');

select tests.keep('case_1', (api.open_case(tests.id('consumo_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "123.456.789-09", "birth_date": "1980-05-02", "city": "Goiânia",
    "uf": "go"}'::jsonb,
  jsonb_build_object('full_name', jsonb_build_object('document', tests.id('doc_a'), 'kind', 'identity'),
                     'cpf', jsonb_build_object('document', tests.id('doc_b'), 'kind', 'identity'),
                     'phone', jsonb_build_object('document', tests.id('doc_a'), 'kind', 'identity'),
                     'street', jsonb_build_object('document', tests.id('doc_a'), 'kind', 'address_proof')),
  '  Atendida por telefone.  ') ->> 'case')::uuid);
select tests.sign_out();

select results_eq(
  $$ select number, area_id, module_key, origin, stage, responsible_id, opened_by, note, is_test
     from cases.cases where id = tests.id('case_1') $$,
  $$ values (1, tests.id('consumo_a'), null::text, 'hand', 'documents', tests.id('lawyer_a'), tests.id('lawyer_a'),
             'Atendida por telefone.', false) $$,
  'the case takes the first number, its area, by hand, in documents, answered for by who opened it'
);
select tests.keep('maria', (select person_id from cases.parties where case_id = tests.id('case_1') and role = 'author'));
select results_eq(
  $$ select full_name, cpf, birth_date, city, uf, org_id from core.people where id = tests.id('maria') $$,
  $$ values ('Maria da Silva Teste', '12345678909', date '1980-05-02', 'Goiânia', 'GO', tests.id('firm_a')) $$,
  'the person is kept with the CPF in digits and the state in capitals'
);
select is((select read from core.people where id = tests.id('maria')),
  jsonb_build_object('full_name', jsonb_build_object('document', tests.id('doc_a'), 'kind', 'identity')),
  'only a field that came with a value, read from a document of the firm, is marked as read');
select is((select count(*)::int from ops.entity_events where entity_id = tests.id('case_1')::text and kind = 'case.opened'), 1,
  'the opening is on the case''s timeline');
select ok(exists (select 1 from ops.audit_events where action = 'cases.case_opened' and entity_id = tests.id('case_1')::text
  and metadata = '{"number": 1, "origin": "hand"}'::jsonb), 'and on the record, with the number and never the person');
select is((select count(*)::int from ops.jobs where kind = 'cases.state' and key = tests.id('case_1')::text and state = 'queued'),
  1, 'the state is asked of the worker at once');

-- The same CPF names the same person: what came fills only what the record lacks.
select tests.sign_in(tests.id('person_a'));
select tests.keep('case_2', (api.open_case(tests.id('consumo_a'),
  '{"full_name": "Outro Nome", "cpf": "12345678909", "birth_date": "1990-01-01", "city": "", "phone": "(62) 99999-0000",
    "street": "Rua das Flores"}'::jsonb,
  jsonb_build_object('street', jsonb_build_object('document', tests.id('doc_a'), 'kind', 'address_proof')), null) ->> 'case')::uuid);
select tests.sign_out();
select is((select person_id from cases.parties where case_id = tests.id('case_2')), tests.id('maria'),
  'a CPF the firm has names the person it has');
select results_eq(
  $$ select full_name, birth_date, city, phone, street from core.people where id = tests.id('maria') $$,
  $$ values ('Maria da Silva Teste', date '1980-05-02', 'Goiânia', '62999990000', 'Rua das Flores') $$,
  'what was given filled only what the record lacked, never over the name, the birth or the city'
);
select is((select read -> 'street' ->> 'kind' from core.people where id = tests.id('maria')), 'address_proof',
  'and the mark of a field it filled joined the record');
select is((select number from cases.cases where id = tests.id('case_2')), 2, 'the next case takes the next number');
select is((select count(*)::int from core.people where org_id = tests.id('firm_a')), 1, 'and no second person');

-- Firm B numbers its own cases, and the same CPF is another person there.
select tests.sign_in(tests.id('person_b'));
select tests.keep('case_b', (api.open_case(tests.id('consumo_b'), '{"full_name": "Maria B", "cpf": "12345678909"}'::jsonb,
  null, null) ->> 'case')::uuid);
select tests.sign_out();
select is((select number from cases.cases where id = tests.id('case_b')), 1, 'firm B starts its own numbering');
select isnt((select person_id from cases.parties where case_id = tests.id('case_b')), tests.id('maria'),
  'the same CPF in another firm is another person');

-- A test firm's case is a test case; a module given opens its area.
insert into core.firm_entitlements (org_id, plan_key, source, limits, test_since)
values (tests.id('firm_a'), 'cortesia', 'courtesy', '{}'::jsonb, now());
insert into core.firm_modules (org_id, module_key) values (tests.id('firm_a'), 'passageiro');
select tests.sign_in(tests.id('lawyer_a'));
select tests.keep('case_3', (api.open_case(tests.id('modulo_a'), '{"full_name": "João Teste", "cpf": "529.982.247-25"}'::jsonb,
  null, null) ->> 'case')::uuid);
select tests.sign_out();
select results_eq(
  $$ select number, module_key, is_test from cases.cases where id = tests.id('case_3') $$,
  $$ values (3, 'passageiro', true) $$,
  'with the module given, its area opens a case of the module, a test case in a test firm'
);

-- Never in a support visit, never without the second factor.
select tests.sign_in(tests.id('lawyer_a'));
select set_config('app.visit', 'on', true);
select throws_ok(format('select api.open_case(%L, %L, null, null)', tests.id('consumo_a'), '{"full_name": "Maria Teste"}'),
  '42501', 'not_in_visit', 'a support visit opens no case');
select tests.sign_out();
select tests.sign_in(tests.id('lawyer_a'), 'aal1');
select throws_ok(format('select api.open_case(%L, %L, null, null)', tests.id('consumo_a'), '{"full_name": "Maria Teste"}'),
  '42501', 'factor_due', 'a session that did not use its second factor opens no case');
select tests.sign_out();

-- ---------- The worker's facts and the state ----------

select is(worker.case_facts(tests.id('case_1')) #>> '{facts,authors}', '1', 'the facts count the authors');
select is(worker.case_facts(tests.id('case_1')) #>> '{facts,link,state}', 'none', 'and the client''s link');
select is(worker.case_facts(tests.id('case_1')) ->> 'org_id', tests.id('firm_a')::text, 'with the case''s firm');
select set_config('tests.rev_1', worker.case_facts(tests.id('case_1')) ->> 'rev', false);
select ok((current_setting('tests.rev_1'))::bigint > 0, 'the case''s marks give it a revision');

create function pg_temp.state(p_holder text) returns jsonb language sql as $$
  select jsonb_build_object('holder', p_holder, 'why', 'wait:link_to_send', 'step', 'documents', 'stepSince', '2099-01-01',
    'stagnantAfter', '2099-01-04', 'nextChangeAt', '2099-01-04', 'flags', '["test"]'::jsonb,
    'lines', '[{"kind": "holds", "owner": "firm", "code": "wait:link_to_send"}]'::jsonb,
    'tabMarks', '{"cliente": 1}'::jsonb, 'ruleVersion', 'caso-v1')
$$;
select ok(worker.case_state_save(tests.id('case_1'), pg_temp.state('firm'), current_setting('tests.rev_1')::bigint),
  'the worker saves the state');
select ok(not worker.case_state_save(tests.id('case_1'), pg_temp.state('firm'), current_setting('tests.rev_1')::bigint),
  'the same state again writes nothing');
select ok(not worker.case_state_save(tests.id('case_1'), pg_temp.state('client'), current_setting('tests.rev_1')::bigint - 1),
  'a state of an older revision never writes over a newer one');
select results_eq(
  $$ select holder, flags, rule_version, org_id from cases.case_state where case_id = tests.id('case_1') $$,
  $$ values ('firm', array['test'], 'caso-v1', tests.id('firm_a')) $$,
  'the saved state, of the case''s firm'
);
select ok(not worker.case_state_save(gen_random_uuid(), pg_temp.state('firm'), 1), 'a case that is none saves nothing');

-- The net: a case with no state, or one whose time has come, is enqueued once.
delete from ops.jobs where kind = 'cases.state';
select is(worker.reconcile_case_state(), 3, 'the net enqueues the three cases with no state, never the one stored');
select is(worker.reconcile_case_state(), 0, 'asked again, nothing: the jobs wait');
delete from ops.jobs where kind = 'cases.state';
update cases.case_state set next_change_at = now() - interval '1 minute' where case_id = tests.id('case_1');
select is(worker.reconcile_case_state(), 4, 'a state whose time came is computed again');

-- ---------- Reading ----------

select tests.sign_in(tests.id('lawyer_a'));
select results_eq(
  $$ select number, area, origin, responsible_id, (state ->> 'holder'), updating, jsonb_array_length(people),
            people -> 0 ->> 'name', people -> 0 ->> 'role'
     from api.case_top(tests.id('case_1')) $$,
  $$ values (1, 'Consumidor', 'hand', tests.id('lawyer_a'), 'firm', false, 1, 'Maria da Silva Teste', 'author') $$,
  'the case''s top: its number, area, who answers, its people and the stored state, up to date'
);
select is((select updating from api.case_top(tests.id('case_2'))), true, 'a case with no state yet says it is updating');
select is((select count(*)::int from api.case_top(tests.id('case_b'))), 0, 'another firm''s case reads nothing');
select results_eq(
  $$ select number, people, holder, total from api.cases_list('abertos', null, null, null, 1, 20) $$,
  $$ values (3, 'João Teste', null::text, 3::bigint), (2, 'Maria da Silva Teste', null, 3), (1, 'Maria da Silva Teste', 'firm', 3) $$,
  'the list: the firm''s open cases, the newest first, with who they are for and the stored holder'
);
select is((select count(*)::int from api.cases_list('escritorio', null, null, null, 1, 20)), 1, 'with the firm: the one whose state says so');
select is((select count(*)::int from api.cases_list('abertos', tests.id('modulo_a'), null, null, 1, 20)), 1, 'by area');
select results_eq($$ select number from api.cases_list('abertos', null, null, '456.789', 1, 20) order by number $$,
  $$ values (1), (2) $$, 'a search by part of the CPF');
select results_eq($$ select number from api.cases_list('abertos', null, null, 'joão', 1, 20) $$, $$ values (3) $$,
  'by the name, case ignored');
select results_eq($$ select number from api.cases_list('abertos', null, null, '2', 1, 20) $$, $$ values (2) $$, 'by the number');
select results_eq($$ select number, total from api.cases_list('abertos', null, null, null, 2, 2) $$, $$ values (1, 3::bigint) $$,
  'a page at a time, with the total of the filter');
select results_eq($$ select abertos, escritorio, cliente, parados, encerrados from api.cases_counts(null, null) $$,
  $$ values (3::bigint, 1::bigint, 0::bigint, 0::bigint, 0::bigint) $$, 'the counts say what the list holds');
select tests.sign_out();

select tests.sign_in(tests.id('person_b'));
select is((select count(*)::int from api.cases_list('abertos', null, null, null, 1, 20)), 1, 'firm B lists its own case only');
select is((select count(*)::int from cases.cases), 1, 'and reads only its own cases');
select is((select count(*)::int from core.people), 1, 'and only its own people');
select tests.sign_out();

-- ---------- A firm that goes ----------

create function pg_temp.drop_person(p uuid) returns void language plpgsql as $$
begin
  delete from core.people where id = p;
  set constraints all immediate;
end
$$;
select throws_ok(format('select pg_temp.drop_person(%L)', tests.id('maria')), '23503', null,
  'a person who is a party of a case that stays is never deleted');
set constraints all deferred;
select set_config('app.erasure', 'on', true);
select lives_ok(format('delete from core.firms where id = %L', tests.id('firm_b')),
  'a firm that goes takes its cases and its people with it');
select is((select count(*)::int from core.people where org_id = tests.id('firm_b')), 0, 'and nothing of it stays');

select * from finish();
