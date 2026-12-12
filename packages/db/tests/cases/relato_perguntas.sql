-- What the client's account lacks (docs/PLANO.md F3; parity CA-032), with two firms: an order that is the case's and
-- lacks something asks it of the client, one question per point, in rounds; the client answers on the link, or a person
-- of the firm for them, and once the round is answered the order is written again with the answers; past the rounds the
-- firm allows, the line of attention waits for a sócio or an advogado, who goes on without the answers; the case's
-- facts carry it; nothing crosses firms.
select plan(21);

select tests.two_firms();
select tests.keep('person_c', tests.person('pessoa.c'));
select tests.member(tests.id('firm_a'), tests.id('person_c'), 'atendimento');
insert into core.firm_areas (org_id, law_area, name, source)
values (tests.id('firm_a'), 'consumidor', 'Consumidor', 'person'), (tests.id('firm_b'), 'consumidor', 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.sign_in(tests.id('person_a'));
select tests.keep('case_a', (api.open_case(tests.id('area_a'), '{"full_name": "Maria da Silva Teste"}'::jsonb, null,
  null) ->> 'case')::uuid);
select set_config('tests.link', api.client_link_make(tests.id('case_a'))::text, false);
select api.account_write(tests.id('case_a'), 'No dia 20 o banco cobrou uma tarifa que eu não contratei.');
select tests.sign_out();
select set_config('app.actor', '', true);
update ref.settings set value = '2'::jsonb where key = 'account_question_rounds';

-- ---------- The first round ----------

select worker.account_ordered(tests.id('case_a'), 'ready', null, null, null,
  '{"cronologia": "20/09: cobrança.", "faltam": ["parte", "pedido"],
    "perguntas": ["Com qual empresa foi o problema?", "O que você espera do processo?"]}'::jsonb);
select results_eq($$ select round::int, code, question from cases.answers where case_id = tests.id('case_a') order by code $$,
  $$ values (1, 'parte', 'Com qual empresa foi o problema?'), (1, 'pedido', 'O que você espera do processo?') $$,
  'what the account lacks is asked, one question per point, in its round');
select is((worker.case_facts(tests.id('case_a')) #>> '{facts,account,questions_open}')::int, 2,
  'the case''s facts count the questions open');
select is(jsonb_array_length(api.link_view(current_setting('tests.link')::jsonb ->> 'token', false) #> '{account,questions}'), 2,
  'the client reads them on the link');
select tests.keep('q_parte', (select id from cases.answers where case_id = tests.id('case_a') and code = 'parte'));
select tests.keep('q_pedido', (select id from cases.answers where case_id = tests.id('case_a') and code = 'pedido'));
select throws_ok(format('select api.link_answer(%L, %L, %L)', current_setting('tests.link')::jsonb ->> 'token',
  tests.id('q_parte'), ''), '22023', 'answer_invalid', 'an answer says something');
select is(api.link_answer(current_setting('tests.link')::jsonb ->> 'token', tests.id('q_parte'), 'Banco Exemplo'), false,
  'the client answers one; the round is not complete');
select throws_ok(format('select api.link_answer(%L, %L, %L)', current_setting('tests.link')::jsonb ->> 'token',
  tests.id('q_parte'), 'De novo'), '22023', 'question_answered', 'an answer given stays');
select tests.sign_in(tests.id('person_a'));
select is(api.answer_for_client(tests.id('case_a'), tests.id('q_pedido'), 'A devolução e uma indenização.'), true,
  'a person of the firm answers the other for the client, and the round is complete');
select tests.sign_out();
select results_eq($$ select code, answered_by, answered_person is not null from cases.answers where case_id = tests.id('case_a')
                     order by code $$,
  $$ values ('parte', 'client', false), ('pedido', 'firm', true) $$, 'each answer with who gave it');
select is((select state from cases.account_order where case_id = tests.id('case_a')), 'ordering',
  'the order is written again with the answers');
select is(jsonb_array_length(worker.account_order_target(tests.id('case_a')) -> 'answers'), 2, 'which it reads');

-- ---------- The rounds end: a sócio or an advogado goes on ----------

select worker.account_ordered(tests.id('case_a'), 'ready', null, null, null,
  '{"cronologia": "20/09: cobrança.", "faltam": ["solucao"], "perguntas": ["O que você já tentou?"]}'::jsonb);
select is((select count(*)::int from cases.answers where case_id = tests.id('case_a') and answer is null), 1,
  'what still lacks is asked in the next round');
select tests.keep('q_solucao', (select id from cases.answers where case_id = tests.id('case_a') and answer is null));
select api.link_answer(current_setting('tests.link')::jsonb ->> 'token', tests.id('q_solucao'), 'Liguei no banco.');
select worker.account_ordered(tests.id('case_a'), 'ready', null, null, null,
  '{"cronologia": "20/09: cobrança.", "faltam": ["consequencias"], "perguntas": ["O que você perdeu?"]}'::jsonb);
select is((select count(*)::int from cases.answers where case_id = tests.id('case_a') and answer is null), 0,
  'past the rounds the firm allows, nothing more is asked');
select is((worker.case_facts(tests.id('case_a')) #>> '{facts,account,unanswered}')::boolean, true,
  'the account waits for a sócio or an advogado');
select results_eq($$ select for_functions from ops.attention where kind = 'cases.account_unanswered'
                     and case_id = tests.id('case_a') $$,
  $$ values (array['socio', 'advogado']::core.firm_function[]) $$, 'the line of attention says so');
select tests.sign_in(tests.id('person_c'));
select throws_ok(format('select api.account_go_on(%L)', tests.id('case_a')), '42501', 'not_your_decision',
  'the attendance does not go on without the answers');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select isnt(api.account_go_on(tests.id('case_a')), null, 'a sócio goes on without them');
select tests.sign_out();
select results_eq($$ select go_on_at is not null, go_on_by from cases.account_order where case_id = tests.id('case_a') $$,
  $$ values (true, tests.id('person_a')) $$, 'kept with who and when');
select is((select count(*)::int from ops.attention where kind = 'cases.account_unanswered'), 0,
  'and the line of attention closes');
select is((worker.case_facts(tests.id('case_a')) #>> '{facts,account,unanswered}')::boolean, false,
  'the case goes on');

-- ---------- Nothing across firms ----------

select tests.sign_in(tests.id('person_b'));
select throws_ok(format('select api.answer_for_client(%L, %L, %L)', tests.id('case_a'), tests.id('q_parte'), 'x'),
  'P0002', 'case_not_found', 'another firm answers nothing of it');
select throws_ok(format('select api.account_go_on(%L)', tests.id('case_a')), 'P0002', 'case_not_found',
  'nor goes on with it');
select tests.sign_out();
