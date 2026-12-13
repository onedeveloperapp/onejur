-- A person's data received or erased at their request (docs/PLANO.md F4; parity CA-098; D10), with two firms: a lawyer
-- cannot, who manages the firm can; the erasure is refused while a case of the person is open; it keeps the name and
-- the CPF and takes the rest of the record, the documents with their files, the client's account and its answers, the
-- texts and names of the conversations (the dates and counts stay) and what the AI answered about them; it is recorded
-- with counts only; the export carries the person's data; nothing crosses firms.
select plan(16);

select tests.two_firms();
select tests.keep('person_c', tests.person('pessoa.c'));
select tests.member(tests.id('firm_a'), tests.id('person_c'), 'advogado');
insert into core.firm_areas (org_id, law_area, name, source) values (tests.id('firm_a'), 'consumidor', 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.sign_in(tests.id('person_a'));
select api.whatsapp_connect(null, 'simulator', 'sim-aaaaaaaa', null, '5562900000001', 'Simulador');
select tests.keep('case_a', (api.open_case(tests.id('area_a'), '{"full_name": "Maria da Silva Teste", "cpf": "52998224725"}'::jsonb,
  null, null) ->> 'case')::uuid);
select api.account_write(tests.id('case_a'), 'No dia 20 o banco cobrou uma tarifa que eu não contratei.');
select tests.sign_out();
select set_config('app.actor', '', true);
select tests.keep('maria', (select person_id from cases.parties where case_id = tests.id('case_a')));
update core.people set phone = '62999990001', email = 'maria@exemplo.test', city = 'Goiânia' where id = tests.id('maria');
select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object('type', 'message', 'phoneNumberId',
  'sim-aaaaaaaa', 'from', '5562999990001', 'contactName', 'Maria', 'providerMessageId', 'wamid.1', 'kind', 'text',
  'body', 'Minha senha do banco é outra coisa.')));
update msg.conversations set person_id = tests.id('maria');
-- What the team did in the conversation since: a suggestion, a message left for later, the answer about broadcasts.
insert into msg.suggestions (org_id, conversation_id, user_id, status, body, finished_at)
select org_id, id, tests.id('person_a'), 'done', 'Maria, a senha do banco você não manda aqui.', now()
from msg.conversations where person_id = tests.id('maria');
insert into msg.scheduled_messages (org_id, conversation_id, author, body, send_at)
select org_id, id, tests.id('person_a'), 'Maria, amanhã confirmo a sua senha nova.', now() + interval '1 day'
from msg.conversations where person_id = tests.id('maria');
insert into msg.authorizations (org_id, person_id, wa_id, channel, question, answer)
values (tests.id('firm_a'), tests.id('maria'), '5562999990001', 'whatsapp', 'Posso mandar as novidades do escritório?', 'yes');

-- ---------- Who, and when ----------

select tests.sign_in(tests.id('person_c'));
select throws_ok(format('select api.person_erase(%L)', tests.id('maria')), '42501', 'not_allowed',
  'a lawyer does not erase a person''s data');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select throws_ok(format('select api.person_erase(%L)', tests.id('maria')), '22023', 'person_has_open_case',
  'never while a case of the person is open');
select is(api.person_export(tests.id('maria')) #>> '{pessoa,email}', 'maria@exemplo.test', 'the export carries the record');
select is(jsonb_array_length(api.person_export(tests.id('maria')) #> '{conversas,0,mensagens}'), 1,
  'and the conversations');
select is(api.person_export(tests.id('maria')) #>> '{autorizacoes,0,resposta}', 'yes',
  'and the answers about broadcasts');
select tests.sign_out();
update cases.cases set stage = 'closed', close_reason = 'Encerrado para o teste do apagamento.' where id = tests.id('case_a');

-- ---------- The erasure ----------

select tests.sign_in(tests.id('person_a'));
select ok((api.person_erase(tests.id('maria')) ->> 'messages')::int = 1, 'who manages the firm erases, with the counts');
select results_eq($$ select full_name, cpf, email, phone, city, erased_at is not null from core.people where id = tests.id('maria') $$,
  $$ values ('Maria da Silva Teste', '52998224725', null::text, null::text, null::text, true) $$,
  'the name and the CPF stay, the rest of the record goes');
select is((select count(*)::int from cases.accounts where case_id = tests.id('case_a')), 0, 'the client''s account goes');
select results_eq($$ select count(*)::int, count(body)::int from msg.messages
                     where conversation_id = (select id from msg.conversations where person_id = tests.id('maria')) $$,
  $$ values (1, 0) $$, 'the conversation keeps the count of its messages and none of their texts');
select is((select profile_name from msg.conversations where person_id = tests.id('maria')), null,
  'nor the name the WhatsApp gave');
select is((select count(*)::int from msg.contacts), 0, 'nor the name the phone keeps');
select results_eq($$ select (select count(*)::int from msg.suggestions),
                            (select string_agg(status || ':' || body, ',') from msg.scheduled_messages),
                            (select count(*)::int from msg.authorizations) $$,
  $$ values (0, 'cancelled:Apagado a pedido da pessoa.', 0) $$,
  'nor what was suggested, left for later or answered about broadcasts');
select ok((select counts ? 'files' from ops.erasures where subject_id = tests.id('maria')::text), 'it is recorded with counts');
select throws_ok(format('select api.person_erase(%L)', tests.id('maria')), '22023', 'person_erased', 'once');
select tests.sign_out();

select tests.sign_in(tests.id('person_b'));
select throws_ok(format('select api.person_export(%L)', tests.id('maria')), 'P0002', 'person_not_found',
  'another firm reaches none of it');
select is((select count(*)::int from ops.erasures), 0, 'nor its record');
select tests.sign_out();

select * from finish();
