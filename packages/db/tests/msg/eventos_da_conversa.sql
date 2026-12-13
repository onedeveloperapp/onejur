-- What OneJur and the team did in a conversation, in its thread (docs/PLANO.md F4; parity AT-049), with two firms: a
-- case opened from it, the team called with why, a person taking it and giving it back, each a line with who; the
-- thread reads them; nothing crosses firms.
select plan(13);

select tests.two_firms();
select tests.keep('person_c', tests.person('pessoa.c'));
select tests.member(tests.id('firm_a'), tests.id('person_c'), 'advogado');
insert into core.firm_areas (org_id, law_area, name, source) values (tests.id('firm_a'), 'consumidor', 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.sign_in(tests.id('person_a'));
select api.whatsapp_connect(null, 'simulator', 'sim-aaaaaaaa', null, '5562900000001', 'Simulador');
select tests.sign_out();
select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object(
  'type', 'message', 'phoneNumberId', 'sim-aaaaaaaa', 'from', '5562999990001', 'contactName', 'Maria Teste',
  'providerMessageId', 'wamid.1', 'kind', 'text', 'body', 'O banco cobrou uma tarifa.')));
select tests.keep('conv', (select id from msg.conversations));

select worker.turn_apply(tests.id('conv'), jsonb_build_object(
  'seen_until', (worker.turn_target(tests.id('conv')) ->> 'newest'), 'path', 'case', 'reply', 'Obrigado por contar.',
  'reply_mode', 'send', 'open_case', jsonb_build_object('area_id', tests.id('area_a'), 'summary', 'Tarifa.')),
  'https://onejur.exemplo');
select results_eq($$ select kind, (detail ->> 'number')::int from ops.entity_events
                     where entity_type = 'conversation' and entity_id = tests.id('conv')::text $$,
  $$ values ('conversation.case_opened', (select number from cases.cases where org_id = tests.id('firm_a'))) $$,
  'a case opened from the conversation is a line of its thread');

select worker.turn_apply(tests.id('conv'), '{"call_team": "Quer falar com o advogado."}'::jsonb, 'test');
select is((select detail ->> 'reason' from ops.entity_events where kind = 'conversation.called'),
  'Quer falar com o advogado.', 'the team called, with why');

select tests.sign_in(tests.id('person_a'));
select api.conversation_hold(tests.id('conv'), 'take');
select api.conversation_hold(tests.id('conv'), 'give_back');
select results_eq($$ select kind, actor_type, actor_id from ops.entity_events
                     where kind in ('conversation.taken', 'conversation.given_back') order by id $$,
  $$ values ('conversation.taken', 'person', tests.id('person_a')), ('conversation.given_back', 'person', tests.id('person_a')) $$,
  'a person taking it and giving it back, with who');
select is(jsonb_array_length(api.conversation_thread(tests.id('conv')) -> 'events'), 4, 'the thread reads them all');
select is(api.conversation_thread(tests.id('conv')) #>> '{events,2,by}',
  (select display_name from core.profiles where id = tests.id('person_a')), 'saying who');

-- ---------- Passed to a colleague ----------

select throws_ok(format('select api.conversation_pass(%L, %L, null)', tests.id('conv'), tests.id('person_a')), '22023',
  'pass_person', 'never to oneself');
select throws_ok(format('select api.conversation_pass(%L, %L, null)', tests.id('conv'), tests.id('person_b')), '22023',
  'pass_person', 'nor to anyone not of the firm');
select api.conversation_pass(tests.id('conv'), tests.id('person_c'), 'Ela quer falar do contrato de novo.');
select results_eq($$ select holder, held_by from msg.conversations where id = tests.id('conv') $$,
  $$ values ('person', tests.id('person_c')) $$, 'passed, the colleague holds the conversation');
select results_eq($$ select body, mentions from msg.notes where conversation_id = tests.id('conv') $$,
  $$ values ('Ela quer falar do contrato de novo.', array[tests.id('person_c')]) $$,
  'the note stays, citing the colleague');
select tests.sign_out();
select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object(
  'type', 'message', 'phoneNumberId', 'sim-aaaaaaaa', 'from', '5562999990001', 'providerMessageId', 'wamid.9',
  'kind', 'text', 'body', 'Alguém pode me ajudar?')));
select tests.sign_in(tests.id('person_a'));
select is((api.conversations_counts() ->> 'equipe')::int, 0,
  '"Esperando você" does not count for who passed it');
select tests.sign_out();
select tests.sign_in(tests.id('person_c'));
select is((api.conversations_counts() ->> 'equipe')::int, 1, 'it waits for the colleague, as their bell says');
select tests.sign_out();
select results_eq($$ select (select count(*)::int from ops.entity_events where kind = 'conversation.passed'),
                            (select count(*)::int from msg.notifications where user_id = tests.id('person_c')
                             and message_key = 'atendimento.bell_passed') $$,
  $$ values (1, 1) $$, 'the thread says it, and the colleague is told on the bell');

select tests.sign_in(tests.id('person_b'));
select is(api.conversation_thread(tests.id('conv')), null, 'a person of another firm never reads it');
select tests.sign_out();

select * from finish();
