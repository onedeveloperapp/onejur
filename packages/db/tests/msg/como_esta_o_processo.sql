-- "Como está o meu processo?" in the conversation (docs/PLANO.md F4; parity AT-031), with two firms: the turn reads, for
-- the number the client registered, what their link shows of each case (the same facts the link reads: with whom it
-- is, the lawyer while still of the firm, the lawsuits with court, comarca and day filed); for another number, never
-- how the case is; when the conversation calls a person, the lawyer of the case is told on their bell, once per wait;
-- nothing crosses firms.
select plan(9);

select tests.two_firms();
insert into core.firm_areas (org_id, law_area, name, source) values (tests.id('firm_a'), 'consumidor', 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.sign_in(tests.id('person_a'));
select api.whatsapp_connect(null, 'simulator', 'sim-aaaaaaaa', null, '5562900000001', 'Simulador');
select tests.keep('case_a', (api.open_case(tests.id('area_a'), '{"full_name": "Maria da Silva Teste"}'::jsonb, null,
  null) ->> 'case')::uuid);
select tests.sign_out();
select set_config('app.actor', '', true);
select tests.keep('maria', (select person_id from cases.parties where case_id = tests.id('case_a')));
update core.people set phone = '62999990001' where id = tests.id('maria');
update cases.cases set responsible_id = tests.id('person_a') where id = tests.id('case_a');
insert into lawsuits.lawsuits (org_id, case_id, cnj, court, kind, unit, comarca, class_name, filed_on, origin)
values (tests.id('firm_a'), tests.id('case_a'), '00001234820998090051', 'TJGO', 'juizado', '3º Juizado Especial Cível',
        'Goiânia', 'Procedimento do Juizado Especial Cível', '2099-02-10', 'import');
select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object('type', 'message', 'phoneNumberId',
  'sim-aaaaaaaa', 'from', '5562999990001', 'providerMessageId', 'wamid.1', 'kind', 'text',
  'body', 'Como está o meu processo?')));
select tests.keep('conv', (select id from msg.conversations));
update msg.conversations set person_id = tests.id('maria');

-- ---------- The registered number reads what the link shows ----------

select is((worker.turn_target(tests.id('conv')) #>> '{cases,0,cadastrado}')::boolean, true,
  'the number the client registered is theirs in the case');
select is(worker.turn_target(tests.id('conv')) #> '{cases,0,link}',
  private.link_facts(tests.id('case_a'), (select id from cases.parties where case_id = tests.id('case_a'))),
  'it reads the same facts the link reads');
select is(worker.turn_target(tests.id('conv')) #>> '{cases,0,link,lawyer}',
  (select display_name from core.profiles where id = tests.id('person_a')), 'with the lawyer of the case');
select results_eq($$ select l ->> 'court_name', l ->> 'comarca', l ->> 'filed_on'
                     from jsonb_array_elements(worker.turn_target(tests.id('conv')) #> '{cases,0,link,lawsuits}') l $$,
  $$ values ('Tribunal de Justiça de Goiás', 'Goiânia', '2099-02-10') $$,
  'and its lawsuits, with the court, the comarca and the day filed');

-- ---------- Another number ----------

update core.people set phone = '62999990002' where id = tests.id('maria');
select results_eq($$ select (worker.turn_target(tests.id('conv')) #>> '{cases,0,cadastrado}')::boolean,
                            worker.turn_target(tests.id('conv')) #> '{cases,0,link}' $$,
  $$ values (false, 'null'::jsonb) $$, 'another number never reads how the case is');
update core.people set phone = '62999990001' where id = tests.id('maria');

-- ---------- The lawyer told ----------

select worker.turn_apply(tests.id('conv'), '{"call_team": "A pessoa pergunta do processo."}'::jsonb, 'test');
select results_eq($$ select user_id, message_key, params ->> 'number', link from msg.notifications
                     where message_key = 'atendimento.bell_client_waits' $$,
  $$ values (tests.id('person_a'), 'atendimento.bell_client_waits',
             (select number::text from cases.cases where id = tests.id('case_a')), '/atendimento?c=' || tests.id('conv')) $$,
  'when the conversation calls a person, the lawyer of the case is told on their bell');
select worker.turn_apply(tests.id('conv'), '{"call_team": "De novo."}'::jsonb, 'test');
select is((select count(*)::int from msg.notifications where message_key = 'atendimento.bell_client_waits'), 1,
  'once per wait');

update cases.cases set responsible_id = null where id = tests.id('case_a');
select is(worker.turn_target(tests.id('conv')) #>> '{cases,0,link,lawyer}', null,
  'a case with no lawyer names none');

-- ---------- Nothing crosses firms ----------

select tests.sign_in(tests.id('person_b'));
select throws_ok($$ select private.link_facts(tests.id('case_a'), null) $$, '42501', null,
  'a person of a firm never reaches it');
select tests.sign_out();

select * from finish();
