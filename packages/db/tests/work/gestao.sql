-- The firm's numbers, the control of its cases, the closing goals and the weekly summary (docs/PLANO.md F11; parity
-- TR-051, TR-052, TR-054 to TR-056, TR-080), with two firms: the numbers' set holds the firm's own filed lawsuits with
-- what their courts decided, for who reads the numbers only, and the test cases only while the firm has no real case;
-- the margins only to who reads the books; every cut of the control counts what the list of /casos lists under the same
-- cut; the board counts each case at its step; a goal is saved, refused, archived with its reason and brought back, on
-- the record, and counts the closings of its period; a case closes once; the weekly summary is owed to who decides for
-- the firm, reserved once per person and week, written with its own stop link, which stops it in one click; and nothing
-- crosses firms.
select plan(65);

select tests.two_firms();
select tests.keep('person_c', tests.person('caio.gestao'));
select tests.keep('person_d', tests.person('dora.gestao'));
select tests.keep('person_e', tests.person('eva.gestao'));
select tests.member(tests.id('firm_a'), tests.id('person_c'), 'advogado');
select tests.member(tests.id('firm_a'), tests.id('person_d'), 'atendimento');
select tests.member(tests.id('firm_a'), tests.id('person_e'), 'controladoria');
insert into core.firm_areas (org_id, law_area, name, source)
values (tests.id('firm_a'), 'consumidor', 'Consumidor', 'person'), (tests.id('firm_b'), null, 'Família', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.keep('area_b', (select id from core.firm_areas where org_id = tests.id('firm_b')));
select set_config('tests.today', ((now() at time zone 'America/Sao_Paulo')::date)::text, true);

select tests.sign_in(tests.id('person_a'));
select tests.keep('case_a', (api.open_case(tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "12345678909"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.keep('case_t', (api.open_case(tests.id('area_a'),
  '{"full_name": "Ana Teste", "cpf": "11144477735"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select tests.keep('case_b', (api.open_case(tests.id('area_b'),
  '{"full_name": "João de Souza Teste", "cpf": "52998224725"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
update cases.cases set is_test = true where id in (tests.id('case_t'), tests.id('case_b'));

-- Each case where its rule put it (the worker writes it; here by hand).
insert into cases.case_state (case_id, org_id, holder, why, step, step_since, rule_version)
values (tests.id('case_a'), tests.id('firm_a'), 'client', 'documents_owed', 'documents', now() - interval '20 days', 'caso-v1'),
       (tests.id('case_t'), tests.id('firm_a'), 'platform', 'papers_next', 'documents', now() - interval '2 days', 'caso-v1'),
       (tests.id('case_b'), tests.id('firm_b'), 'client', 'documents_owed', 'documents', now() - interval '20 days', 'caso-v1');

-- A lawsuit of each firm in court, filed 40 days ago; firm A's moved 35 days ago and was judged.
insert into lawsuits.lawsuits (org_id, case_id, cnj, court, kind, comarca, unit, origin, status, filed_on)
values (tests.id('firm_a'), tests.id('case_a'), '00000018820998090001', 'TJGO', 'juizado', 'Anápolis',
        '1º Juizado Especial Cível', 'filing', 'filed', current_date - 40)
returning tests.keep('lawsuit_a', id);
insert into lawsuits.lawsuits (org_id, case_id, cnj, court, kind, comarca, origin, status, filed_on)
values (tests.id('firm_b'), tests.id('case_b'), '00000027320998090001', 'TJGO', 'juizado', 'Anápolis', 'filing', 'filed',
        current_date - 40)
returning tests.keep('lawsuit_b', id);
insert into lawsuits.lawyers (lawsuit_id, org_id, user_id) values (tests.id('lawsuit_a'), tests.id('firm_a'), tests.id('person_c'));
insert into lawsuits.movements (org_id, lawsuit_id, case_id, source, source_id, at, title)
values (tests.id('firm_a'), tests.id('lawsuit_a'), tests.id('case_a'), 'stand_in', 'm-1', now() - interval '35 days',
        'Conclusos para sentença');
insert into lawsuits.facts (org_id, lawsuit_id, case_id, kind, result, cents, per_claimant, rule, by_platform)
values (tests.id('firm_a'), tests.id('lawsuit_a'), tests.id('case_a'), 'sentenca', 'procedente', 500000, true,
        'sentenca-v1', true);
insert into fin.case_costs (org_id, case_id, description, cents, spent_on, paid_by)
values (tests.id('firm_a'), tests.id('case_a'), 'Custas iniciais', 5000, current_date, 'firm');

-- ---------- The numbers (TR-051, TR-052, TR-055) ----------

select tests.sign_in(tests.id('person_c'));
select is(jsonb_array_length(api.gestao_numbers(false) -> 'rows'), 1,
  'a lawyer reads the firm''s own filed lawsuit, never another firm''s');
select results_eq(
  $$ select r ->> 'court', r ->> 'unit', r ->> 'result', (r ->> 'judged_checked')::boolean, (r ->> 'unchecked')::int,
            (r ->> 'value_cents')::int, r -> 'lawyers' ->> 0
     from jsonb_array_elements(api.gestao_numbers(false) -> 'rows') r $$,
  $$ values ('TJGO', '1º Juizado Especial Cível', 'procedente', false, 1, 500000, 'Caio Gestao') $$,
  'with its court, unit, judgment read by OneJur and not checked, its value per claimant and its lawyer');
select results_eq(
  $$ select (n ->> 'tests_counted')::boolean, (n ->> 'has_real')::boolean, (n ->> 'test_cases')::int
     from api.gestao_numbers(false) n $$,
  $$ values (false, true, 1) $$, 'with a real case the test cases are out, and said');
select is(api.gestao_margins(false), null, 'a lawyer who does not read the books sees no margin');
select is(api.gestao_control_board(null, false, null), null, 'nor the control of the cases');
select is(api.gestao_goals(), null, 'nor the goals');
select tests.sign_out();

select tests.sign_in(tests.id('person_d'));
select is(api.gestao_numbers(false), null, 'the attendance does not read the numbers');
select tests.sign_out();

select tests.sign_in(tests.id('person_a'));
select results_eq(
  $$ select (m ->> 'fees_cents')::int, (m ->> 'costs_cents')::int, (m ->> 'margin_cents')::int
     from jsonb_array_elements(api.gestao_margins(false)) m $$,
  $$ values (0, 5000, -5000) $$, 'who reads the books sees each case''s fees against its direct costs');
select tests.sign_out();

select tests.sign_in(tests.id('person_b'));
select results_eq(
  $$ select (n ->> 'tests_counted')::boolean, jsonb_array_length(n -> 'rows') from api.gestao_numbers(false) n $$,
  $$ values (true, 1) $$, 'a firm with no real case counts its test cases, and says so');
select is(api.gestao_tests_cut(false), null, 'and its cut of who is counted is none');
select is(jsonb_array_length(api.gestao_margins(false)), 0, 'its margins are its own');
select tests.sign_out();

-- ---------- The control: each cut counts what the list lists (TR-054, TR-055) ----------

select tests.sign_in(tests.id('person_e'));
select is(api.gestao_tests_cut(false), '{"real": true}'::jsonb, 'firm A, with a real case, counts its real cases');
select is(api.gestao_tests_cut(true), null, 'unless asked for its test cases too');
select set_config('tests.cuts', jsonb_build_object(
  'docs', jsonb_build_object('step', 'documents'),
  'stagnant', jsonb_build_object('step', 'documents', 'before', (current_date - 10)::text),
  'platform', jsonb_build_object('holder', 'platform'),
  'moved', jsonb_build_object('moved_since', (current_date - 6)::text),
  'quiet', jsonb_build_object('quiet_before', (current_date - 30)::text),
  'never', jsonb_build_object('never_read', true))::text, true);
select results_eq(
  $$ select (c ->> 'docs')::int, (c ->> 'stagnant')::int, (c ->> 'platform')::int, (c ->> 'moved')::int,
            (c ->> 'quiet')::int, (c ->> 'never')::int
     from api.gestao_control_counts(null, false, current_setting('tests.cuts')::jsonb) c $$,
  $$ values (1, 1, 0, 0, 1, 1) $$,
  'the control counts the real cases at a step, stagnant there, with OneJur, moved, quiet and never read');
select results_eq(
  $$ select (c ->> 'docs')::int, (c ->> 'platform')::int
     from api.gestao_control_counts(null, true, current_setting('tests.cuts')::jsonb) c $$,
  $$ values (2, 1) $$, 'and the test case too when asked');
select is((select count(*)::int from api.cases_list('abertos', null, null, null, 1, 100,
             '{"real": true, "step": "documents"}'::jsonb)), 1,
  'the list of /casos under the same cut holds the cases the number counted');
select is((select count(*)::int from api.cases_list('abertos', null, null, null, 1, 100,
             jsonb_build_object('real', true, 'quiet_before', (current_date - 30)::text))), 1,
  'and so for a cut of the court');
select is((select count(*)::int from api.cases_list('abertos', null, null, null, 1, 100,
             jsonb_build_object('real', true, 'step', 'documents', 'before', (current_date - 30)::text))), 0,
  'a case that reached its step after the day is not past it');
select is((select abertos::int from api.cases_counts(null, null, '{"real": true}'::jsonb)), 1,
  'the list''s own counts take the cut too');
select is((select count(*)::int from api.cases_list('abertos', null, null, null, 1, 100) where is_test), 1,
  'with no cut the list holds the test case, and says it is one');
select results_eq(
  $$ select g ->> 'col', (g ->> 'n')::int from api.gestao_control_board(null, false, null) b,
            jsonb_array_elements(b -> 'ages') g $$,
  $$ values ('documents', 1) $$, 'the board counts the real case at its step, by the day it reached it');
select is(jsonb_array_length(api.gestao_control_board(null, true, null) -> 'cards'), 2,
  'and draws the test case when asked');
select is((select c ->> 'holder' from jsonb_array_elements(api.gestao_control_board(null, true, null) -> 'cards') c
           where c ->> 'id' = tests.id('case_t')::text), 'platform', 'each card says who has the case now');
select ok((api.gestao_control_board(null, false, null) -> 'limits' ->> 'documents')::int = 15,
  'with the limits of the setting, which the rule reads');
select is(jsonb_array_length(api.gestao_control_board(null, false, null) -> 'areas'), 1, 'and the stock of each area');
select tests.sign_out();

select tests.sign_in(tests.id('person_b'));
select is((select count(*)::int from api.cases_list('abertos', null, null, null, 1, 100,
             jsonb_build_object('quiet_before', (current_date - 30)::text))), 1,
  'firm B''s own lawsuit, filed 40 days ago and never moved, is quiet by its filing day');
select tests.sign_out();

-- ---------- The closing goals (TR-056) ----------

select tests.sign_in(tests.id('person_e'));
select tests.keep('goal_1', api.gestao_goal_save(null, current_date - 5, current_date + 5, null, null, 3));
select tests.sign_out();
select is((select count(*)::int from ops.audit_events where action = 'work.closing_goal_saved'
             and entity_id = tests.id('goal_1')::text), 1, 'the controladoria creates a goal, on the record');
select tests.sign_in(tests.id('person_e'));
select throws_ok(format('select api.gestao_goal_save(null, %L::date, %L::date, null, null, 3)', current_date,
  current_date - 1), '22023', 'period', 'a period that ends before it starts is refused');
select throws_ok(format('select api.gestao_goal_save(null, %L::date, %L::date, null, null, 3)', current_date,
  current_date + 400), '22023', 'period', 'and one longer than a year');
select throws_ok(format('select api.gestao_goal_save(null, %L::date, %L::date, null, null, 0)', current_date,
  current_date + 1), '22023', 'target', 'a goal of no closing is refused');
select throws_ok(format('select api.gestao_goal_save(null, %L::date, %L::date, null, %L, 3)', current_date,
  current_date + 1, 'consumo'), '22023', 'case_type', 'a kind of case with no area is refused');
select throws_ok(format('select api.gestao_goal_save(null, %L::date, %L::date, %L::uuid, null, 3)', current_date,
  current_date + 1, tests.id('area_b')), '22023', 'area', 'another firm''s area is refused');
select lives_ok(format('select api.gestao_goal_save(%L::uuid, %L::date, %L::date, %L::uuid, null, 4)',
  tests.id('goal_1'), current_date - 5, current_date + 5, tests.id('area_a')), 'the goal is changed to an area');
select throws_ok(format('select api.gestao_goal_archive(%L::uuid, true, %L)', tests.id('goal_1'), 'x'), '22023', 'reason',
  'archiving asks the reason');
select lives_ok(format('select api.gestao_goal_archive(%L::uuid, true, %L)', tests.id('goal_1'), 'Trocada pela do mês'),
  'and archives with it');
select throws_ok(format('select api.gestao_goal_save(%L::uuid, %L::date, %L::date, null, null, 4)', tests.id('goal_1'),
  current_date, current_date + 1), '22023', 'archived', 'an archived goal is not changed');
select lives_ok(format('select api.gestao_goal_archive(%L::uuid, false, null)', tests.id('goal_1')),
  'it is brought back');
select results_eq(
  $$ select g ->> 'area', (g ->> 'target')::int, g ->> 'archived_at', (g ->> 'closings')::int
     from jsonb_array_elements(api.gestao_goals() -> 'goals') g $$,
  $$ values ('Consumidor', 4, null::text, 0) $$, 'the goal reads its area, target and no closing yet');
select tests.sign_out();

select tests.sign_in(tests.id('person_d'));
select throws_ok(format('select api.gestao_goal_save(null, %L::date, %L::date, null, null, 3)', current_date,
  current_date + 1), '42501', 'not_allowed', 'the attendance does not manage the goals');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select throws_ok(format('select api.gestao_goal_archive(%L::uuid, true, %L)', tests.id('goal_1'), 'Não é meu'), 'P0002',
  'goal_not_found', 'another firm never reaches the goal');
select is(jsonb_array_length(api.gestao_goals() -> 'goals'), 0, 'nor reads it');
select tests.sign_out();

-- ---------- A case closes once (CA-012, fechamento-v1 run by the worker) ----------

update cases.needs set state = 'accepted', state_since = now() - interval '3 days' where case_id = tests.id('case_a');
select worker.case_advance(tests.id('case_a'));
select tests.keep('paper_a', (select id from docs.case_papers where case_id = tests.id('case_a')));
select tests.keep('file_a', (select r.file_id from worker.paper_reserve(tests.id('paper_a'), 4000) r));
select worker.file_measured(tests.id('file_a'), repeat('a', 64), 4000, 'application/pdf', 1);
select worker.paper_issued(tests.id('paper_a'), tests.id('file_a'), 'ABCDEFGHJKMN', 'Procuração · Caso 1');
insert into docs.signature_envelopes (org_id, case_id, paper_id, document_id, method, provider_id, state,
  signed_file_id, signed_at)
values (tests.id('firm_a'), tests.id('case_a'), tests.id('paper_a'),
        (select document_id from docs.case_papers where id = tests.id('paper_a')), 'simulador', 'sim-gestao-1',
        'signed', tests.id('file_a'), now() - interval '1 day');

select tests.as_worker();
select results_eq(
  $$ select jsonb_array_length(f -> 'signed'), (select bool_and(n ->> 'state' = 'accepted')
                                                from jsonb_array_elements(f -> 'needs') n), jsonb_typeof(f -> 'kept')
     from worker.closing_facts(tests.id('case_a')) f $$,
  $$ values (1, true, 'null') $$, 'the rule reads the signed paper and the accepted documents');
select ok(worker.reconcile_closings() >= 1, 'the hourly net asks the case with a signed paper');
select tests.sign_out();
select is((select count(*)::int from ops.jobs where kind = 'work.closing' and key = tests.id('case_a')::text
             and state = 'queued'), 1, 'once');
select is((select count(*)::int from ops.jobs where kind = 'work.closing' and key = tests.id('case_b')::text), 0,
  'never a case with no signed paper');
select tests.as_worker();
select ok(worker.closing_save(tests.id('case_a'), jsonb_build_object(
    'signedAt', now() - interval '1 day', 'papersAt', now() - interval '3 days', 'closedAt', now() - interval '1 day',
    'closedOn', current_setting('tests.today'), 'ruleVersion', 'fechamento-v1'), 5),
  'what the rule decided is stored with its version');
select ok(not worker.closing_save(tests.id('case_a'), jsonb_build_object(
    'signedAt', null, 'papersAt', null, 'closedAt', null, 'closedOn', null, 'ruleVersion', 'fechamento-v1'), 9),
  'a case closes once: a later computation never undoes it');
select tests.sign_out();
delete from ops.jobs where kind = 'work.closing';
select tests.as_worker();
select is(worker.reconcile_closings(), 0, 'and the net asks it no more');
select tests.sign_out();

select tests.sign_in(tests.id('person_e'));
select is((select (g ->> 'closings')::int from jsonb_array_elements(api.gestao_goals() -> 'goals') g), 1,
  'the goal of its area counts the closing of its period');
select tests.sign_out();

-- ---------- The weekly summary (TR-080) ----------

select tests.as_worker();
select set_config('tests.week', (current_date - 7)::text, true);
select results_eq(
  $$ select f ->> 'org_id', f -> 'people' from jsonb_array_elements(worker.weekly_digest_owed(
       current_setting('tests.week')::date, 50)) f where (f ->> 'org_id')::uuid = tests.id('firm_a') $$,
  $$ select tests.id('firm_a')::text, jsonb_build_array(tests.id('person_a')) $$,
  'the summary is owed to who decides for the firm, never to a lawyer or the controladoria');
select is((select jsonb_typeof(f -> 'facts' -> 'cases') from jsonb_array_elements(worker.weekly_digest_owed(
             current_setting('tests.week')::date, 50)) f where (f ->> 'org_id')::uuid = tests.id('firm_a')), 'object',
  'with the firm''s week in numbers');
select is(worker.weekly_digest_reserve(tests.id('firm_a'), tests.id('person_a'), current_setting('tests.week')::date,
  false), 'queued', 'a week with something to say is reserved and queued');
select is(worker.weekly_digest_reserve(tests.id('firm_a'), tests.id('person_a'), current_setting('tests.week')::date,
  false), 'already', 'once');
select is(worker.weekly_digest_reserve(tests.id('firm_b'), tests.id('person_b'), current_setting('tests.week')::date,
  true), 'nothing', 'an empty week is kept as skipped');
select tests.sign_out();
select set_config('tests.notice', (select id from ops.outbound_notices where kind = 'work.weekly_digest'
  and org_id = tests.id('firm_a') and occurrence = current_setting('tests.week'))::text, true);
select tests.as_worker();
select set_config('tests.read', worker.weekly_digest_read(current_setting('tests.notice')::bigint)::text, true);
select results_eq(
  $$ select r ->> 'email', r -> 'facts' ->> 'week', char_length(r ->> 'stop_token') > 20
     from (select current_setting('tests.read')::jsonb as r) x $$,
  $$ values ('pessoa.a@exemplo.test', (current_setting('tests.week')::date
             - (extract(isodow from current_setting('tests.week')::date)::int - 1))::text, true) $$,
  'the summary is written with the address, the week from its Monday and a stop link of its own');
select is(worker.weekly_digest_skip((current_date - 14)), 2,
  'past its window, whoever is still owed that week is kept as skipped, never sent');
select tests.sign_out();

select is(api.weekly_digest_stop(current_setting('tests.read')::jsonb ->> 'stop_token'), 'stopped',
  'the e-mail''s own link stops the summary in one click');
select is(api.weekly_digest_stop(current_setting('tests.read')::jsonb ->> 'stop_token'), 'already', 'and says so again');
select is((api.weekly_digest_link(current_setting('tests.read')::jsonb ->> 'stop_token') ->> 'stopped')::boolean, true,
  'its page reads it stopped');
select is(api.weekly_digest_stop('um-token-que-nao-abre-nada-aqui'), null, 'a link that does not open stops nothing');

select tests.sign_in(tests.id('person_a'));
select is((api.weekly_digest_mine() ->> 'on')::boolean, false, 'the settings say it is stopped');
select lives_ok('select api.weekly_digest_set(true)', 'and turn it on again');
select is((api.weekly_digest_mine() ->> 'on')::boolean, true, 'which it is');
select tests.sign_out();
select tests.sign_in(tests.id('person_c'));
select is(api.weekly_digest_mine(), null, 'a lawyer has no summary card');
select throws_ok('select api.weekly_digest_set(false)', '42501', 'not_allowed', 'nor turns it on or off');
select tests.sign_out();
