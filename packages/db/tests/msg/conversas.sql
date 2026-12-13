-- The list of conversations (docs/PLANO.md F4; parity AT-048, AT-051), with two firms: the counts of each view over
-- every conversation; one filter at a time (unread, waiting two hours, the window closing, asked to stop, only mine);
-- the search by name, number and the words of the messages; the order by who waits the longest; the contact's card
-- with the person's cases; nothing crosses firms.
select plan(15);

select tests.two_firms();
select tests.sign_in(tests.id('person_a'));
select api.whatsapp_connect(null, 'simulator', 'sim-aaaaaaaa', null, '5562900000001', 'Simulador');
select tests.sign_out();
select api.whatsapp_deliver('simulator', jsonb_build_array(
  jsonb_build_object('type', 'message', 'phoneNumberId', 'sim-aaaaaaaa', 'from', '5562999990001', 'contactName', 'Maria Teste',
    'providerMessageId', 'wamid.1', 'kind', 'text', 'body', 'O banco cobrou uma tarifa.', 'timestamp', now() - interval '3 hours'),
  jsonb_build_object('type', 'message', 'phoneNumberId', 'sim-aaaaaaaa', 'from', '5562999990002', 'contactName', 'Paulo Teste',
    'providerMessageId', 'wamid.2', 'kind', 'text', 'body', 'Bom dia.', 'timestamp', now() - interval '21 hours')));
select tests.keep('maria', (select id from msg.conversations where wa_id = '5562999990001'));
select tests.keep('paulo', (select id from msg.conversations where wa_id = '5562999990002'));
update msg.conversations set last_inbound_at = now() - interval '3 hours', last_message_at = now() - interval '3 hours'
where id = tests.id('maria');
update msg.conversations set last_inbound_at = now() - interval '21 hours', last_message_at = now() - interval '21 hours',
  unread = 0, holder = 'person', held_by = tests.id('person_a') where id = tests.id('paulo');

select tests.sign_in(tests.id('person_a'));
select is(api.conversations_counts() - 'areas', '{"todas": 2, "equipe": 1, "onejur": 1}'::jsonb, 'the counts of each view');
select is((select array_agg(name order by name) from api.conversations_list('todas', 1, 'nao_lidas')),
  array['Maria Teste'], 'unread');
select is((select array_agg(name order by name) from api.conversations_list('todas', 1, 'janela')),
  array['Paulo Teste'], 'the window closing in four hours');
select is((select array_agg(name order by name) from api.conversations_list('todas', 1, 'espera')),
  array['Maria Teste', 'Paulo Teste'], 'waiting more than two hours');
select is((select array_agg(name order by name) from api.conversations_list('todas', 1, 'minhas')),
  array['Paulo Teste'], 'only mine');
select is((select array_agg(name) from api.conversations_list('todas', 1, null, 'tarifa')), array['Maria Teste'],
  'the search reads the words of the messages');
select is((select array_agg(name) from api.conversations_list('todas', 1, null, '9990002')), array['Paulo Teste'],
  'and the number');
select is((select array_agg(name) from api.conversations_list('todas', 1, null, 'paulo')), array['Paulo Teste'],
  'and the name');
select is((select array_agg(name) from api.conversations_list('todas', 1, null, null, 'espera')),
  array['Paulo Teste', 'Maria Teste'], 'who waits the longest first');
select ok((select waits_since from api.conversations_list('todas', 1, null, 'maria')) < now() - interval '2 hours',
  'each row says since when the client waits');
select is((select array_agg(name) from api.conversations_list('todas', 1, null, null, null, null, 'onejur')),
  array['Maria Teste'], 'who holds it: OneJur');
select is((select array_agg(name) from api.conversations_list('todas', 1, null, null, null, null,
                                                               tests.id('person_a')::text)),
  array['Paulo Teste'], 'or a person of the firm');
select is((select count(*)::int from api.conversations_list('todas', 1, null, null, null, gen_random_uuid())), 0,
  'an area none of the people has a case in lists none');
select tests.sign_out();
select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object('type', 'message', 'phoneNumberId',
  'sim-aaaaaaaa', 'from', '5562999990002', 'providerMessageId', 'wamid.3', 'kind', 'text', 'body', 'SAIR')));
select tests.sign_in(tests.id('person_a'));
select is((select array_agg(name) from api.conversations_list('todas', 1, 'pararam')), array['Paulo Teste'],
  'asked to stop');
select tests.sign_out();

select tests.sign_in(tests.id('person_b'));
select is((select count(*)::int from api.conversations_list('todas', 1, null, 'tarifa')), 0,
  'another firm finds none of its conversations');
select tests.sign_out();

select * from finish();
