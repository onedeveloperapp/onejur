-- The check of a client's data in the conversation (docs/PLANO.md F4; parity AT-042), with two firms: it may begin only
-- once the identity is accepted and nothing more is owed; a step kept waits for the client's answer, which goes to the
-- check and not to the turn; what the client corrects or adds is written over the record, checked as the record checks
-- it; the end marks the record as checked; an address to correct calls a person; nothing crosses firms.
select plan(18);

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
update core.people set phone = '62999990001', cpf = '12345678909', birth_date = '1990-03-14' where id = tests.id('maria');
select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object('type', 'message', 'phoneNumberId',
  'sim-aaaaaaaa', 'from', '5562999990001', 'providerMessageId', 'wamid.1', 'kind', 'text', 'body', 'Oi')));
select tests.keep('conv', (select id from msg.conversations));
update msg.conversations set person_id = tests.id('maria');

select is(worker.data_check_target(tests.id('conv')) ->> 'may_begin', 'false', 'not before the identity is accepted');
update cases.needs set state = 'not_have' where case_id = tests.id('case_a') and not essential;
update cases.needs set state = 'accepted' where case_id = tests.id('case_a') and essential;
select is(worker.data_check_target(tests.id('conv')) ->> 'may_begin', 'true',
  'once it is and nothing more is owed, it may begin');

select is(worker.data_check_apply(tests.id('conv'), '{"reply": "Confira os seus dados", "step": {"step": "dados"}}'),
  true, 'the summary is written');
select results_eq($$ select (select chat_step ->> 'step' from msg.conversation_flow where conversation_id = tests.id('conv')),
                            (select count(*)::int from msg.messages where conversation_id = tests.id('conv')
                               and direction = 'out' and body = 'Confira os seus dados') $$,
  $$ values ('dados', 1) $$, 'and the step kept, waiting');
select is(worker.data_check_target(tests.id('conv')) ->> 'may_begin', 'false', 'never begun twice');

-- ---------- The client answers ----------

delete from ops.jobs where kind in ('msg.turn', 'msg.data_check');
-- One transaction keeps one now(): the step was written before the answer.
update msg.conversation_flow set chat_step = chat_step || '{"at": "2000-01-01T00:00:00Z"}' where conversation_id = tests.id('conv');
update msg.messages set created_at = '1999-12-31T00:00:00Z' where wa_message_id = 'wamid.1';
select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object('type', 'message', 'phoneNumberId',
  'sim-aaaaaaaa', 'from', '5562999990001', 'providerMessageId', 'wamid.2', 'kind', 'text', 'body', '1')));
select results_eq($$ select (select count(*)::int from ops.jobs where kind = 'msg.data_check'),
                            (select count(*)::int from ops.jobs where kind = 'msg.turn'),
                            worker.data_check_target(tests.id('conv')) ->> 'said' $$,
  $$ values (1, 0, '1') $$, 'the answer goes to the check, never to the turn');

select is(worker.turn_apply(tests.id('conv'), '{"path": "triage", "reply": "Oi", "reply_mode": "send"}', 'ai') ->> 'done',
  'in_check', 'a turn begun before writes nothing over the check');
select worker.data_check_apply(tests.id('conv'),
  '{"reply": "Qual é a sua profissão?", "step": {"step": "profissao"}, "person": {"nationality": "brasileira", "marital_status": "casado(a)", "cpf": "123", "full_name": " "}}');
select results_eq($$ select nationality, marital_status, cpf, full_name from core.people where id = tests.id('maria') $$,
  $$ values ('brasileira', 'casado(a)', '12345678909', 'Maria da Silva Teste') $$,
  'what the client said is written, and a value the record would not take is not');
select worker.data_check_apply(tests.id('conv'),
  '{"reply": "Obrigado, Maria. Os seus dados estão completos.", "step": null, "person": {"profession": "professora"}, "checked": true}');
select results_eq($$ select p.profession, p.data_checked_at is not null,
                            (select chat_step from msg.conversation_flow where conversation_id = tests.id('conv')) is null
                     from core.people p where p.id = tests.id('maria') $$,
  $$ values ('professora', true, true) $$, 'the end marks the record as checked by the client');

-- ---------- An address to correct ----------

update core.people set data_checked_at = null where id = tests.id('maria');
select worker.data_check_apply(tests.id('conv'),
  '{"reply": "Uma pessoa vai conferir.", "step": null, "call_team": "Corrigir o endereço"}');
select results_eq($$ select waits_reason, chat_step is null from msg.conversation_flow where conversation_id = tests.id('conv') $$,
  $$ values ('Corrigir o endereço', true) $$, 'an address to correct calls a person');
select is((select count(*)::int from ops.attention where kind = 'msg.waits_team' and org_id = tests.id('firm_a')), 1,
  'who sees it in the firm''s attention');

-- ---------- The authorization of the firm's broadcasts (D35; AT-067) ----------

select is(worker.data_check_target(tests.id('conv')) ->> 'ask_broadcast', 'false', 'not asked while the platform does not ask it');
update ref.settings set value = '{"ask": true, "send": false}'::jsonb where key = 'broadcasts';
select is(worker.data_check_target(tests.id('conv')) ->> 'ask_broadcast', 'true', 'asked once it does');
select worker.data_check_apply(tests.id('conv'),
  '{"reply": "Combinado.", "step": null, "authorization": {"answer": "yes", "question": "Você quer receber por aqui as novidades do escritório?"}}');
select results_eq($$ select answer, question, wa_id, person_id, message_id is not null, revoked_at is null from msg.authorizations $$,
  $$ values ('yes', 'Você quer receber por aqui as novidades do escritório?', '5562999990001', tests.id('maria'), true, true) $$,
  'the answer is kept with the question exactly as it was asked and the message that answered');
select is(worker.data_check_target(tests.id('conv')) ->> 'ask_broadcast', 'false', 'never asked again');
select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object('type', 'message', 'phoneNumberId',
  'sim-aaaaaaaa', 'from', '5562999990001', 'providerMessageId', 'wamid.9', 'kind', 'text', 'body', 'SAIR')));
select is((select revoked_how from msg.authorizations), 'sair', 'SAIR revokes it');

-- ---------- Nothing crosses firms ----------

select tests.sign_in(tests.id('person_b'));
select throws_ok($$ select worker.data_check_target(tests.id('conv')) $$, '42501', null,
  'a person of a firm never reaches the check');
select is((select count(*)::int from msg.authorizations), 0, 'nor reads another firm''s register');
select tests.sign_out();

select * from finish();
