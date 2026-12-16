-- The questions about what the client's account lacks, asked in the conversation (docs/PLANO.md F4; parity AT-043,
-- AT-045, CA-032), with two firms: owed by whoever of the case writes, one at a time; nothing begins over a document
-- asked or a question that waits; the client's text answers it (an audio, once heard), kept with the WhatsApp and the
-- message, and the round complete has the order written again; a turn writes nothing over a question that waits; the
-- notice of the questions is not sent while the conversation may be written to; nothing crosses firms.
select plan(16);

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
update cases.cases set stage = 'documents' where id = tests.id('case_a');
update cases.needs set state = 'accepted' where case_id = tests.id('case_a');
insert into cases.answers (org_id, case_id, round, code, question, created_at) values
  (tests.id('firm_a'), tests.id('case_a'), 1, 'aviso', 'Quando você soube do problema?', now() - interval '2 minutes'),
  (tests.id('firm_a'), tests.id('case_a'), 1, 'gastos', 'Você teve algum gasto por causa disso?', now() - interval '1 minute');
select tests.keep('q1', (select id from cases.answers where code = 'aviso'));
select tests.keep('q2', (select id from cases.answers where code = 'gastos'));
select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object('type', 'message', 'phoneNumberId',
  'sim-aaaaaaaa', 'from', '5562999990001', 'providerMessageId', 'wamid.1', 'kind', 'text', 'body', 'Oi')));
select tests.keep('conv', (select id from msg.conversations));

-- ---------- Owed by whoever of the case writes ----------

select is((select count(*)::int from private.questions_owed(tests.id('conv'))), 0,
  'a conversation of no person of the case owes nothing');
update msg.conversations set person_id = tests.id('maria');
select results_eq($$ select answer_id from private.questions_owed(tests.id('conv')) $$,
  $$ values (tests.id('q1')), (tests.id('q2')) $$, 'a party of the case owes them, in the order they were asked');
delete from ops.jobs where kind in ('msg.turn', 'msg.client_link', 'msg.signature_link', 'msg.question');

select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object('type', 'message', 'phoneNumberId',
  'sim-aaaaaaaa', 'from', '5562999990001', 'providerMessageId', 'wamid.2', 'kind', 'text', 'body', 'Tudo bem?')));
select results_eq($$ select (select count(*)::int from ops.jobs where kind = 'msg.question'),
                            (select count(*)::int from ops.jobs where kind = 'msg.turn') $$,
  $$ values (1, 0) $$, 'a client who owes answers and writes is asked the question first, not answered by the turn');
delete from ops.jobs where kind = 'msg.question';

-- ---------- One thing at a time ----------

insert into msg.conversation_flow (conversation_id, org_id, paper_asked)
values (tests.id('conv'), tests.id('firm_a'), (select id from cases.needs where case_id = tests.id('case_a') limit 1))
on conflict (conversation_id) do update set paper_asked = excluded.paper_asked;
select is((worker.question_target(tests.id('conv')) ->> 'busy')::boolean, true, 'a document asked holds the conversation');
select is(worker.question_write(tests.id('conv'), 'Quando você soube do problema?', tests.id('q1')), false,
  'and no question is written over it');
update msg.conversation_flow set paper_asked = null where conversation_id = tests.id('conv');
select is(worker.question_write(tests.id('conv'), 'Quando você soube do problema?', tests.id('q1')), true,
  'once it ends, the question is written');
select is((select question_asked from msg.conversation_flow where conversation_id = tests.id('conv')), tests.id('q1'),
  'and kept as the one the next text answers');
select is((select jsonb_build_object('done', worker.turn_apply(tests.id('conv'),
             '{"reply": "Posso ajudar?"}'::jsonb, 'test') ->> 'done')), '{"done": "in_questions"}'::jsonb,
  'a turn writes nothing over a question that waits');
delete from ops.jobs where kind in ('msg.send', 'msg.question');

-- ---------- The answer ----------

select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object('type', 'message', 'phoneNumberId',
  'sim-aaaaaaaa', 'from', '5562999990001', 'providerMessageId', 'wamid.3', 'kind', 'audio',
  'media', jsonb_build_object('id', 'media-1', 'mime', 'audio/ogg'))));
select results_eq($$ select (select answer from cases.answers where id = tests.id('q1')),
                            (select count(*)::int from ops.jobs where kind = 'msg.question'),
                            (select count(*)::int from ops.jobs where kind = 'msg.fetch_media') $$,
  $$ values (null::text, 0, 1) $$,
  'an audio is heard before it answers (msg/audio_na_conversa.sql): the question is not asked again over it');
delete from ops.jobs where kind in ('msg.question', 'msg.fetch_media', 'msg.turn');

select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object('type', 'message', 'phoneNumberId',
  'sim-aaaaaaaa', 'from', '5562999990001', 'providerMessageId', 'wamid.4', 'kind', 'text',
  'body', 'Soube no aeroporto, na hora do embarque.')));
select results_eq($$ select answer, answered_by, channel, message_id from cases.answers where id = tests.id('q1') $$,
  $$ values ('Soube no aeroporto, na hora do embarque.', 'client', 'whatsapp',
             (select id from msg.messages where wa_message_id = 'wamid.4')) $$,
  'the client''s text answers it, kept with the WhatsApp and the message that answered');
select results_eq($$ select (select question_asked from msg.conversation_flow where conversation_id = tests.id('conv')),
                            (select payload ->> 'answered' from ops.jobs where kind = 'msg.question'),
                            (select count(*)::int from ops.jobs where kind = 'msg.turn') $$,
  $$ values (null::uuid, tests.id('q1')::text, 0) $$, 'and OneJur goes on to the next, the turn silent');
select is((select count(*)::int from ops.audit_events where action = 'cases.question_answered'
           and entity_id = tests.id('case_a')::text and actor_type = 'client'), 1, 'recorded as the client''s word');

select worker.question_write(tests.id('conv'), 'Você teve algum gasto?', tests.id('q2'));
select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object('type', 'message', 'phoneNumberId',
  'sim-aaaaaaaa', 'from', '5562999990001', 'providerMessageId', 'wamid.5', 'kind', 'text', 'body', 'Não tive gastos.')));
select is((select state from cases.account_order where case_id = tests.id('case_a')), 'ordering',
  'the round complete has the order of the facts written again with the answers');

-- ---------- The notice of the questions ----------

insert into cases.answers (org_id, case_id, round, code, question)
values (tests.id('firm_a'), tests.id('case_a'), 2, 'parte', 'Com quem você falou na companhia?');
select is((select count(*)::int from private.notice_candidates(tests.id('case_a')) where kind = 'notice.case_questions'),
  0, 'the notice of the questions is not sent while the client may be written to in the conversation');

-- ---------- The order the team reads ----------

insert into msg.messages (org_id, conversation_id, number_id, direction, kind, body, state, author, created_at)
select tests.id('firm_a'), tests.id('conv'), number_id, 'out', 'text', 'Pergunta escrita antes.', 'sent', 'onejur',
       now() + interval '10 seconds' from msg.conversations where id = tests.id('conv');
insert into msg.messages (org_id, conversation_id, number_id, direction, kind, body, state, author, created_at, wa_at)
select tests.id('firm_a'), tests.id('conv'), number_id, 'in', 'text', 'Resposta no mesmo segundo.', 'received', 'client',
       now() + interval '10.6 seconds', date_trunc('second', now() + interval '10 seconds')
from msg.conversations where id = tests.id('conv');
select tests.sign_in(tests.id('person_a'));
select is((select jsonb_path_query_array(api.conversation_thread(tests.id('conv')) -> 'messages', '$[last - 1 to last].body')),
  '["Pergunta escrita antes.", "Resposta no mesmo segundo."]'::jsonb,
  'the team reads the messages in the order OneJur received or wrote them, not by the vendor''s whole seconds');
select tests.sign_out();

-- ---------- Nothing crosses firms ----------

select tests.sign_in(tests.id('person_b'));
select throws_ok($$ select worker.question_target(tests.id('conv')) $$, '42501', null,
  'a person of a firm never reaches it');
select tests.sign_out();

select * from finish();
