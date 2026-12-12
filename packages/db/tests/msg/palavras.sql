-- The firm's own words of OneJur's messages (docs/PLANO.md F4; parity AT-026), with two firms: who manages the firm or
-- a sócio writes them, a lawyer cannot; the database refuses a value missing, a value it does not know, a dash, an
-- exclamation mark and a promise; each text is a new version, never rewritten, and an empty one goes back to the
-- platform's; the turn reads the text in force; nothing crosses firms.
select plan(12);

select tests.two_firms();
select tests.keep('person_c', tests.person('pessoa.c'));
select tests.member(tests.id('firm_a'), tests.id('person_c'), 'advogado');

select tests.sign_in(tests.id('person_c'));
select throws_ok($$ select api.firm_message_save('greeting', 'Olá. Aqui é {who}.') $$, '42501', 'not_allowed',
  'a lawyer does not write the firm''s words');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.firm_message_save('greeting', 'Olá, tudo bem? Conte o que aconteceu.') $$, '22023',
  'message_value_missing', 'the presentation keeps who speaks');
select throws_ok($$ select api.firm_message_save('greeting', 'Olá, {nome}. Aqui é {who}.') $$, '22023',
  'message_value_unknown', 'a value the message does not know is refused');
select throws_ok($$ select api.firm_message_save('called_person', 'Uma pessoa vai continuar — aguarde.') $$, '22023',
  'message_dash', 'a dash is refused');
select throws_ok($$ select api.firm_message_save('called_person', 'Uma pessoa vai continuar!') $$, '22023',
  'message_exclamation', 'an exclamation mark is refused');
select throws_ok($$ select api.firm_message_save('case_opened', 'Garantimos o seu direito.') $$, '22023',
  'message_promise', 'a promise of a result is refused');
select is(api.firm_message_save('greeting', 'Bom dia. Aqui fala {who}. Conte o que aconteceu.'), 1, 'a text is written');
select is(api.firm_message_save('greeting', 'Bom dia. Aqui fala {who}. Pode contar o que aconteceu.'), 2,
  'a change is a new version');
select is((select count(*)::int from msg.firm_messages where key = 'greeting'), 2, 'and the first is kept');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select api.whatsapp_connect(null, 'simulator', 'sim-aaaaaaaa', null, '5562900000001', 'Simulador');
select tests.sign_out();
select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object(
  'type', 'message', 'phoneNumberId', 'sim-aaaaaaaa', 'from', '5562999990001', 'providerMessageId', 'wamid.1',
  'kind', 'text', 'body', 'Oi.')));
select is(worker.turn_target((select id from msg.conversations)) #>> '{words,greeting}',
  'Bom dia. Aqui fala {who}. Pode contar o que aconteceu.', 'the turn reads the text in force');
select tests.sign_in(tests.id('person_a'));
select api.firm_message_save('greeting', '');
select tests.sign_out();
select is(worker.turn_target((select id from msg.conversations)) #>> '{words,greeting}', null,
  'an empty text goes back to the platform''s');
select tests.sign_in(tests.id('person_b'));
select is((api.firm_messages_view() #>> '{messages,0,firm}'), null, 'another firm reads its own words');
select tests.sign_out();

select * from finish();
