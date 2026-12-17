-- The list of cases, its numbers and the timeline (parity CA-026, CA-081, CA-082, CA-083), with two firms: every view's
-- count opens a list of that size; the cases in court; the month's new, filed and ended ones against the same days of
-- the month before, never counting what an import brought; the search by the lawsuit's number, and in the default view
-- over the ended cases too, a name found word by word; a page past the last one reads the last one; the kind of case as
-- a filter and its list; the lawsuits on the case's top; the timeline, the newest first, a page at a time; nothing
-- across firms.
select plan(27);

select tests.two_firms();
insert into core.firm_areas (org_id, law_area, name, source)
values (tests.id('firm_a'), 'consumidor', 'Consumidor', 'person'),
       (tests.id('firm_b'), 'consumidor', 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.keep('area_b', (select id from core.firm_areas where org_id = tests.id('firm_b')));

select tests.sign_in(tests.id('person_a'));
select tests.keep('hand', (api.open_case(tests.id('area_a'), '{"full_name": "Joana Teste"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.keep('closed', (api.open_case(tests.id('area_a'), '{"full_name": "Pedro Teste"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.keep('filed', (api.open_case(tests.id('area_a'), '{"full_name": "Rita Teste"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.keep('old', (api.open_case(tests.id('area_a'), '{"full_name": "Ana Antiga Teste"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.keep('batch', api.import_start(null, null, 2));
select api.import_add(tests.id('batch'), jsonb_build_array(
  jsonb_build_object('line', 2, 'cnj', '00100015020995180001', 'client_name', 'Carla Trabalho Teste', 'kind', 'comum',
    'closed', false, 'area_id', tests.id('area_a'), 'class_name', 'Ação Trabalhista'),
  jsonb_build_object('line', 3, 'cnj', '10002348820998260100', 'client_name', 'Davi Encerrado Teste', 'kind', 'comum',
    'closed', true, 'area_id', tests.id('area_a'), 'class_name', 'Divórcio Litigioso')));
select api.import_commit(tests.id('batch'));
select tests.sign_out();

select tests.sign_in(tests.id('person_b'));
select api.open_case(tests.id('area_b'), '{"full_name": "Outra Firma Teste"}'::jsonb, null, null);
select tests.sign_out();

-- The state each case's rule would store; one closed by hand this month; one filed by the firm this month; one opened
-- in the middle of the same days of the month before.
insert into cases.case_state (case_id, org_id, holder, why, step, step_since, rule_version)
select c.id, c.org_id, case when c.stage = 'filed' then 'court' else 'client' end, 'x', 'documents', now(), 'caso-v1'
from cases.cases c where c.stage not in ('closed', 'refused');
update cases.cases set stage = 'closed', stage_since = now(), close_reason = 'Encerrado pelo escritório no teste'
where id = tests.id('closed');
insert into lawsuits.lawsuits (org_id, case_id, cnj, court, origin)
values (tests.id('firm_a'), tests.id('filed'), '50001236020998090051', 'TJGO', 'filing');
update cases.cases
set opened_at = private.month_start(-1) + (now() - private.month_start(0)) / 2,
    stage_since = private.month_start(-1) + (now() - private.month_start(0)) / 2
where id = tests.id('old');
insert into ops.entity_events (org_id, entity_type, entity_id, kind, actor_type, actor_id)
values (tests.id('firm_a'), 'case', tests.id('hand')::text, 'case.link_made', 'person', tests.id('person_a')),
       (tests.id('firm_a'), 'case', tests.id('hand')::text, 'case.link_opened', 'client', null);

select tests.sign_in(tests.id('person_a'));
select results_eq(
  $$ select abertos, escritorio, cliente, tribunal, parados, encerrados, novos_mes, ajuizados_mes, encerrados_mes
     from api.cases_counts(null, null) $$,
  $$ values (4::bigint, 0::bigint, 3::bigint, 1::bigint, 0::bigint, 2::bigint, 3::bigint, 1::bigint, 1::bigint) $$,
  'the views and the month''s numbers: the import''s cases never new, the one it brought ended never ended this month');
select is((select count(*)::int from api.cases_list('tribunal', null, null, null, 1, 100)), 1,
  'the lawsuit an import brought is in court');
select is((select array_agg(v order by v) from (values ('abertos'), ('escritorio'), ('cliente'), ('tribunal'),
             ('parados'), ('encerrados'), ('novos_mes'), ('ajuizados_mes'), ('encerrados_mes')) x(v)
           where (select count(*) from api.cases_list(v, null, null, null, 1, 100))
                 <> (select to_jsonb(k) ->> v from api.cases_counts(null, null) k)::bigint), null,
  'every count opens a list of the size it says');
select results_eq($$ select number from api.cases_list('novos_mes', null, null, null, 1, 100) order by number $$,
  $$ values (1), (2), (3) $$, 'the new ones of the month are the ones opened this month, never an import''s');
select results_eq($$ select number from api.cases_list('encerrados_mes', null, null, null, 1, 100) $$,
  $$ values (2) $$, 'the ended ones of the month are the ones ended this month');
select results_eq($$ select number from api.cases_list('ajuizados_mes', null, null, null, 1, 100) $$,
  $$ values (3) $$, 'the filed ones are the ones the firm filed this month');
select results_eq($$ select abertos_antes, novos_antes, ajuizados_antes, encerrados_antes from api.cases_counts(null, null) $$,
  $$ values (1::bigint, 1::bigint, 0::bigint, 0::bigint) $$, 'and the same days of the month before');

select results_eq($$ select number, lawsuit from api.cases_list('abertos', null, null, '0010001-50.2099', 1, 100) $$,
  $$ values (5, '00100015020995180001') $$, 'the lawsuit''s number finds its case, and the row carries it');
select is((select count(*)::int from api.cases_list('abertos', null, null, '0010001', 1, 100)), 0,
  'a few digits are never a lawsuit''s number');
select is((select count(*)::int from api.cases_list('abertos', null, null, '0010001-50', 1, 100)), 1,
  'its sequence and check digits are');
select results_eq($$ select number from api.cases_list('abertos', null, null, 'pedro', 1, 100) $$, $$ values (2) $$,
  'a search in the default view finds an ended case too');
select is((select count(*)::int from api.cases_list('cliente', null, null, 'pedro', 1, 100)), 0,
  'while a view chosen keeps to its own cases');
select results_eq($$ select number from api.cases_list('abertos', null, null, 'TESTE antiga', 1, 100) $$, $$ values (4) $$,
  'a name is found word by word, in any order, case ignored');
select results_eq($$ select count(*)::int, min(total)::int from api.cases_list('abertos', null, null, null, 99, 3) $$,
  $$ values (1, 4) $$, 'a page past the last one reads the last one');
select results_eq($$ select case_type, cases from api.case_types(null) $$,
  $$ values ('Ação Trabalhista', 1::bigint), ('Divórcio Litigioso', 1) $$, 'the kinds of case the firm has');
select results_eq($$ select number from api.cases_list('encerrados', null, 'Divórcio Litigioso', null, 1, 100) $$,
  $$ values (6) $$, 'the kind of case filters the list');
select results_eq($$ select encerrados from api.cases_counts(null, 'Divórcio Litigioso') $$, $$ values (1::bigint) $$,
  'and its counts');
select results_eq(
  $$ select lawsuits -> 0 ->> 'cnj', lawsuits -> 0 ->> 'court', lawsuits -> 0 ->> 'origin'
     from api.case_top((select id from cases.cases where number = 5 and org_id = tests.id('firm_a'))) $$,
  $$ values ('00100015020995180001', 'TRT18', 'import') $$, 'the case''s top carries its lawsuits');
select is((select jsonb_array_length(lawsuits) from api.case_top(tests.id('hand'))), 0, 'and none where it has none');

-- ---------- The timeline ----------

select results_eq($$ select kind, actor_type, actor from api.case_timeline(tests.id('hand'), null, 20) $$,
  $$ values ('case.link_opened', 'client', null::text), ('case.link_made', 'person', 'Pessoa A'),
            ('case.opened', 'person', 'Pessoa A') $$,
  'everything that happened in the case, the newest first, with who acted');
select is((select count(*)::int from api.case_timeline(tests.id('hand'), null, 2)), 2, 'a page at a time');
select results_eq(format('select kind from api.case_timeline(%L, %s, 20)', tests.id('hand'),
    (select min(id) from api.case_timeline(tests.id('hand'), null, 2))),
  $$ values ('case.opened') $$, 'and the next page from the last one seen');
select is((select detail ->> 'batch' from api.case_timeline(
    (select id from cases.cases where number = 5 and org_id = tests.id('firm_a')), null, 20)),
  tests.id('batch')::text, 'a case an import brought says so, with its batch');
select tests.sign_out();

select tests.sign_in(tests.id('person_b'));
select is((select count(*)::int from api.case_timeline(tests.id('hand'), null, 20)), 0,
  'another firm reads none of its timeline');
select results_eq($$ select abertos, novos_mes from api.cases_counts(null, null) $$, $$ values (1::bigint, 1::bigint) $$,
  'and counts its own cases only');
select is((select count(*)::int from api.case_types(null)), 0, 'nor sees its kinds of case');
select is((select count(*)::int from api.cases_list('abertos', null, null, '00100015020995180001', 1, 100)), 0,
  'nor finds its lawsuits');
select tests.sign_out();
