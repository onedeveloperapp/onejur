-- OneJur's turn in a conversation (docs/PLANO.md F4; parity AT-019 to AT-021, AT-027), with two firms: a person's
-- message in a conversation OneJur holds makes its turn due a few seconds later, never with a person or after SAIR;
-- the turn reads the firm, its areas and the messages, and nothing when nothing is new; a new contact of an area the
-- firm has gets a case opened from the conversation with the client's link in the answer; an answer goes to the outbox
-- or waits for "Enviar", and sending it as written approves it as OneJur's, with who approved it and the conversation
-- still OneJur's, while a text written over it is the person's and takes the conversation; the team is called with why;
-- a person taking it settles what waited; nothing is written in a conversation a person took; a firm that has not
-- said how it works and approved its profile is not ready to serve someone new; nothing crosses firms.
select plan(34);

select tests.two_firms();
insert into core.firm_areas (org_id, law_area, name, source)
values (tests.id('firm_a'), 'consumidor', 'Consumidor', 'person'), (tests.id('firm_b'), 'consumidor', 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.keep('area_b', (select id from core.firm_areas where org_id = tests.id('firm_b')));
select tests.sign_in(tests.id('person_a'));
select tests.keep('number_a', api.whatsapp_connect(null, 'simulator', 'sim-aaaaaaaa', null, '5562900000001', 'Simulador'));
select tests.sign_out();
delete from ops.jobs where kind = 'msg.turn';

select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object(
  'type', 'message', 'phoneNumberId', 'sim-aaaaaaaa', 'from', '5562999990001', 'contactName', 'Maria Teste',
  'providerMessageId', 'wamid.1', 'kind', 'text', 'body', 'O banco cobrou uma tarifa que eu não contratei.',
  'timestamp', now() - interval '1 minute')));
select tests.keep('conv', (select id from msg.conversations where wa_id = '5562999990001'));
select ok((select run_at > now() + interval '5 seconds' from ops.jobs where kind = 'msg.turn' and key = tests.id('conv')::text),
  'the turn comes a few seconds after the message');

-- ---------- What the turn reads ----------

select is(worker.turn_target(tests.id('conv')) ->> 'firm', 'Escritório de Teste A', 'the turn reads the firm');
select is(jsonb_array_length(worker.turn_target(tests.id('conv')) -> 'areas'), 1, 'its areas');
select results_eq($$ select (worker.turn_target(tests.id('conv')) ->> 'firm_ready')::boolean,
                            (worker.turn_target(tests.id('conv')) ->> 'onejur_spoke')::boolean $$,
  $$ values (false, false) $$, 'a firm that has not said how it works is not ready to serve someone new (AT-027)');
insert into core.firm_personalities (org_id, version, profile, examples, status, approved_at)
values (tests.id('firm_a'), 1, '{}'::jsonb, '[]'::jsonb, 'approved', now());
select is((worker.turn_target(tests.id('conv')) ->> 'firm_ready')::boolean, false, 'nor with its profile alone');
insert into core.firm_operation (org_id, states, answered_at) values (tests.id('firm_a'), '{GO}', now())
on conflict (org_id) do update set answered_at = excluded.answered_at;
select is((worker.turn_target(tests.id('conv')) ->> 'firm_ready')::boolean, true, 'with its answer too, it is');
select is(worker.turn_target(tests.id('conv')) #>> '{messages,0,de}', 'pessoa', 'and the messages, with who wrote');
select is(worker.turn_target(tests.id('conv')) ->> 'open_case_mode', 'auto', 'and how much it decides alone');

-- ---------- A new contact of an area the firm has ----------

select is(worker.turn_apply(tests.id('conv'), jsonb_build_object(
  'seen_until', (worker.turn_target(tests.id('conv')) ->> 'newest'), 'path', 'case', 'reply', 'Obrigado por contar.',
  'reply_mode', 'send', 'open_case', jsonb_build_object('area_id', tests.id('area_a'), 'summary', 'Uma tarifa indevida.'),
  'link_text', 'Envie pelo link:'), 'https://onejur.exemplo') ->> 'done', 'applied', 'the turn is applied');
select tests.keep('case_a', (select id from cases.cases where org_id = tests.id('firm_a') and origin = 'conversation'));
select results_eq($$ select k.area_id, k.note, p.full_name, p.phone from cases.cases k
                     join cases.parties x on x.case_id = k.id join core.people p on p.id = x.person_id
                     where k.id = tests.id('case_a') $$,
  $$ values (tests.id('area_a'), 'Uma tarifa indevida.', 'Maria Teste', '5562999990001') $$,
  'a case is opened from the conversation, of that area, for the person by their WhatsApp');
select isnt((select person_id from msg.conversations where id = tests.id('conv')), null, 'the conversation knows them now');
select ok((select body ~ '^Obrigado por contar[.] Envie pelo link: https://onejur[.]exemplo/c/[A-Za-z0-9_-]{32}$'
           from msg.messages where conversation_id = tests.id('conv') and author = 'onejur'),
  'the answer carries the client''s link');
select is((select sent_how from cases.client_link_state where case_id = tests.id('case_a')), 'whatsapp',
  'the link counts as sent by WhatsApp');
select is((select count(*)::int from ops.jobs where kind = 'msg.send'), 1, 'the answer is in the outbox');
select is(worker.turn_target(tests.id('conv')), null, 'with nothing new, the turn reads nothing');
select is((select actor_types from ref.audit_actions where action = 'cases.case_opened_by_one'), array['system'],
  'the case opened by OneJur is on the record as the system''s');

-- ---------- An answer that waits for "Enviar", approved as it was written ----------

select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object(
  'type', 'message', 'phoneNumberId', 'sim-aaaaaaaa', 'from', '5562999990001', 'providerMessageId', 'wamid.1a',
  'kind', 'text', 'body', 'Vocês atendem no sábado?', 'timestamp', now())));
select worker.turn_apply(tests.id('conv'), jsonb_build_object(
  'seen_until', now(), 'path', 'case', 'reply', 'O escritório atende de segunda a sexta.', 'reply_mode', 'draft',
  'draft_why', 'approval'), null);
select tests.sign_in(tests.id('person_a'));
select tests.keep('approved_as_is', api.message_send(tests.id('conv'), '  O escritório atende de segunda a sexta. '));
select isnt((select m ->> 'approved_by' from jsonb_array_elements(api.conversation_thread(tests.id('conv')) -> 'messages') m
              where m ->> 'id' = tests.id('approved_as_is')::text), null,
  'the conversation says who approved it');
select tests.sign_out();
select results_eq($$ select author, approved_by, sent_by from msg.messages where id = tests.id('approved_as_is') $$,
  $$ values ('onejur'::text, tests.id('person_a'), null::uuid) $$,
  'OneJur''s answer sent as it was written goes as OneJur''s, approved by the person');
select is((select holder from msg.conversations where id = tests.id('conv')), 'onejur',
  'and the conversation stays with OneJur');
select is((select count(*)::int from ops.attention where kind = 'msg.draft_waits'), 0, 'what waited is settled');

-- ---------- An answer that waits for "Enviar", written over, and the team ----------

select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object(
  'type', 'message', 'phoneNumberId', 'sim-aaaaaaaa', 'from', '5562999990001', 'providerMessageId', 'wamid.2',
  'kind', 'text', 'body', 'Quanto eu vou ganhar?', 'timestamp', now())));
select worker.turn_apply(tests.id('conv'), jsonb_build_object(
  'seen_until', now(), 'path', 'team', 'reply', 'Você vai ganhar com certeza.', 'reply_mode', 'draft',
  'draft_why', 'publicity', 'call_team', 'Pergunta sobre valores.'), null);
select results_eq($$ select draft_why, waits_reason from msg.conversation_flow where conversation_id = tests.id('conv') $$,
  $$ values ('publicity', 'Pergunta sobre valores.') $$, 'a flagged answer waits for "Enviar", and the team is called');
select is((select count(*)::int from ops.attention where kind in ('msg.waits_team', 'msg.draft_waits')), 2,
  'both wait in the lines of attention');
select is((select count(*)::int from msg.messages where body = 'Você vai ganhar com certeza.'), 0, 'nothing went out');
select tests.sign_in(tests.id('person_a'));
select is((api.conversation_thread(tests.id('conv')) #>> '{draft,why}'), 'publicity', 'the conversation shows it');
select tests.keep('written', api.message_send(tests.id('conv'), 'O escritório vai avaliar o seu caso.'));
select tests.sign_out();
select results_eq($$ select c.holder, c.held_by, m.author from msg.conversations c
                     join msg.messages m on m.conversation_id = c.id
                     where c.id = tests.id('conv') and m.id = tests.id('written') $$,
  $$ values ('person'::text, tests.id('person_a'), 'person'::text) $$,
  'a text written over OneJur''s answer is the person''s, and takes the conversation');
select is((select count(*)::int from ops.attention where kind in ('msg.waits_team', 'msg.draft_waits')), 0,
  'and what waited is settled');

-- ---------- Never with a person, never after SAIR ----------

select tests.sign_in(tests.id('person_a'));
select api.conversation_hold(tests.id('conv'), 'take');
select tests.sign_out();
delete from ops.jobs where kind = 'msg.turn';
select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object(
  'type', 'message', 'phoneNumberId', 'sim-aaaaaaaa', 'from', '5562999990001', 'providerMessageId', 'wamid.3',
  'kind', 'text', 'body', 'Oi?', 'timestamp', now())));
select is((select count(*)::int from ops.jobs where kind = 'msg.turn'), 0, 'with a person, OneJur takes no turn');
select is(worker.turn_apply(tests.id('conv'), '{"reply": "Oi."}'::jsonb, null) ->> 'done', 'not_ours',
  'and a turn already running writes nothing');
select is(worker.turn_target(tests.id('conv')), null, 'nor reads');
select tests.sign_in(tests.id('person_a'));
select api.conversation_hold(tests.id('conv'), 'give_back');
select tests.sign_out();
select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object(
  'type', 'message', 'phoneNumberId', 'sim-aaaaaaaa', 'from', '5562999990001', 'providerMessageId', 'wamid.4',
  'kind', 'text', 'body', 'SAIR', 'timestamp', now())));
select is((select count(*)::int from ops.jobs where kind = 'msg.turn'), 0, 'SAIR takes no turn');
select is(worker.turn_target(tests.id('conv')), null, 'and a person who asked to stop is not read');
select is(worker.reconcile_turn(), 0, 'nor enqueued by the hourly net');

-- ---------- Nothing across firms ----------

select tests.sign_in(tests.id('person_b'));
select is(api.conversation_thread(tests.id('conv')), null, 'another firm reads nothing of it');
select is((select count(*)::int from cases.cases), 0, 'nor its case');
select tests.sign_out();
