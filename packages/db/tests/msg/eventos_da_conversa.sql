-- What OneJur and the team did in a conversation, in its thread (docs/PLANO.md F4; parity AT-049), with two firms: a
-- case opened from it, the team called with why, a person taking it and giving it back, each a line with who; the
-- thread reads them; nothing crosses firms.
select plan(6);

select tests.two_firms();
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
select tests.sign_out();

select tests.sign_in(tests.id('person_b'));
select is(api.conversation_thread(tests.id('conv')), null, 'a person of another firm never reads it');
select tests.sign_out();

select * from finish();
