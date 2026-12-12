-- The firm's WhatsApp (docs/PLANO.md F4; parity AT-001, AT-006, AT-007, AT-009, AT-013, AT-015, AT-020), with two firms:
-- who manages connects one number per firm; a delivery opens a person's conversation, the same message twice is one,
-- and a delivery of one provider never touches a number of another; SAIR stops and VOLTAR takes back; a status moves a
-- message forward and never back; an echo of the firm's phone is the phone's; a person writes only inside the window,
-- through the outbox, claimed once; who holds the conversation; nothing crosses firms.
select plan(30);

select tests.two_firms();
select tests.keep('person_c', tests.person('pessoa.c'));
select tests.member(tests.id('firm_a'), tests.id('person_c'), 'advogado');

-- ---------- Connecting ----------

select tests.sign_in(tests.id('person_c'));
select throws_ok($$ select api.whatsapp_connect(null, 'simulator', 'sim-aaaaaaaa', null, '5562900000001', 'Simulador') $$,
  '42501', 'not_allowed', 'a lawyer who does not manage the firm does not connect it');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select tests.keep('number_a', api.whatsapp_connect(null, 'simulator', 'sim-aaaaaaaa', null, '5562900000001', 'Simulador'));
select throws_ok($$ select api.whatsapp_connect(null, 'simulator', 'sim-bbbbbbbb', null, '5562900000002', 'Outro') $$,
  '23505', 'number_in_use', 'one number in use per firm');
select throws_ok($$ select api.whatsapp_connect(null, 'meta', '123456', 'waba-1', '5562900000003', 'Oficial') $$,
  '22023', 'connection_required', 'the official one needs its connection');
select is((api.whatsapp_view() -> 'number' ->> 'provider'), 'simulator', 'the firm reads its number');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select throws_ok($$ select api.whatsapp_connect(null, 'simulator', 'sim-aaaaaaaa', null, '5562900000001', 'Meu') $$,
  '42501', 'number_of_another_firm', 'another firm never takes a firm''s number');
select tests.keep('number_b', api.whatsapp_connect(null, 'simulator', 'sim-cccccccc', null, '5562900000009', 'Simulador B'));
select tests.sign_out();

-- ---------- What arrives ----------

select is(api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object(
  'type', 'message', 'phoneNumberId', 'sim-aaaaaaaa', 'from', '5562999990001', 'contactName', 'Maria Teste',
  'providerMessageId', 'wamid.1', 'kind', 'text', 'body', 'Oi, preciso de ajuda.', 'timestamp', now()))), 1,
  'a person''s message is applied');
select is(api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object(
  'type', 'message', 'phoneNumberId', 'sim-aaaaaaaa', 'from', '5562999990001', 'contactName', 'Maria Teste',
  'providerMessageId', 'wamid.1', 'kind', 'text', 'body', 'Oi, preciso de ajuda.', 'timestamp', now()))), 0,
  'the same message twice is one');
select tests.keep('conv', (select id from msg.conversations where wa_id = '5562999990001'));
select results_eq($$ select org_id, profile_name, unread, holder, last_direction from msg.conversations
                     where id = tests.id('conv') $$,
  $$ values (tests.id('firm_a'), 'Maria Teste', 1, 'onejur', 'in') $$, 'it opens the person''s conversation, with OneJur');
select is(api.whatsapp_deliver('meta', jsonb_build_array(jsonb_build_object(
  'type', 'message', 'phoneNumberId', 'sim-aaaaaaaa', 'from', '5562999990002', 'providerMessageId', 'wamid.X',
  'kind', 'text', 'body', 'Oi'))), 0, 'a delivery of another provider never touches a simulated number');
select is(api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object(
  'type', 'message', 'phoneNumberId', 'sim-aaaaaaaa', 'from', '5562999990001', 'providerMessageId', 'wamid.2',
  'kind', 'text', 'body', 'SAIR'))), 1, 'SAIR arrives');
select is((select source from msg.stops where org_id = tests.id('firm_a') and wa_id = '5562999990001'), 'keyword',
  'and stops what OneJur writes on its own');
select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object(
  'type', 'message', 'phoneNumberId', 'sim-aaaaaaaa', 'from', '5562999990001', 'providerMessageId', 'wamid.3',
  'kind', 'text', 'body', 'voltar.')));
select is((select count(*)::int from msg.stops where org_id = tests.id('firm_a')), 0, 'VOLTAR takes it back');
select is(private.stop_word('Quero sair do processo'), null, 'a sentence with the word is no stop');

-- ---------- Writing ----------

select tests.sign_in(tests.id('person_a'));
select throws_ok(format('select api.message_send(%L, %L)', tests.id('conv'), ''), '22023', 'message_invalid',
  'a message says something');
select tests.keep('out_1', api.message_send(tests.id('conv'), 'Olá, Maria. Como posso ajudar?'));
select results_eq($$ select holder, held_by, unread from msg.conversations where id = tests.id('conv') $$,
  $$ values ('person', tests.id('person_a'), 0) $$, 'writing takes the conversation');
select is((select state from msg.messages where id = tests.id('out_1')), 'queued', 'the message waits in the outbox');
select is(api.conversation_hold(tests.id('conv'), 'give_back'), 'onejur', 'given back to OneJur');
select is(jsonb_array_length(api.conversation_thread(tests.id('conv')) -> 'messages'), 4, 'the thread reads the messages');
select tests.sign_out();
select is((select count(*)::int from ops.jobs where kind = 'msg.send' and key = tests.id('out_1')::text), 1,
  'the worker sends it');
select is(worker.message_send_claim(tests.id('out_1')) ->> 'to', '5562999990001', 'claimed with who it goes to');
select is(worker.message_send_claim(tests.id('out_1')), null, 'and never twice');
select is(worker.message_sent(tests.id('out_1'), 'sent', 'wamid.OUT1', null), 'sent', 'sent with its id');
select is(api.whatsapp_deliver('simulator', jsonb_build_array(
  jsonb_build_object('type', 'status', 'phoneNumberId', 'sim-aaaaaaaa', 'providerMessageId', 'wamid.OUT1',
                     'status', 'read'),
  jsonb_build_object('type', 'status', 'phoneNumberId', 'sim-aaaaaaaa', 'providerMessageId', 'wamid.OUT1',
                     'status', 'delivered'))), 1, 'a status moves it forward, never back');
select is((select state from msg.messages where id = tests.id('out_1')), 'read', 'it was read');
select is(api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object(
  'type', 'echo', 'phoneNumberId', 'sim-aaaaaaaa', 'to', '5562999990001', 'providerMessageId', 'wamid.E1',
  'kind', 'text', 'body', 'Do celular.'))), 1, 'an echo of the firm''s phone arrives');
select results_eq($$ select holder, (select author from msg.messages where wa_message_id = 'wamid.E1')
                     from msg.conversations where id = tests.id('conv') $$,
  $$ values ('phone', 'phone') $$, 'kept as the phone''s, and the conversation is the phone''s');

-- The window closes 24 hours after the client last wrote.
update msg.conversations set last_inbound_at = now() - interval '25 hours' where id = tests.id('conv');
select tests.sign_in(tests.id('person_a'));
select throws_ok(format('select api.message_send(%L, %L)', tests.id('conv'), 'Oi de novo'), '22023', 'window_closed',
  'free text never goes outside the window');
select tests.sign_out();

-- ---------- Nothing across firms ----------

select tests.sign_in(tests.id('person_b'));
select is((select count(*)::int from api.conversations_list(null, 1)), 0, 'another firm lists none of its conversations');
select is(api.conversation_thread(tests.id('conv')), null, 'nor reads one');
select throws_ok(format('select api.message_send(%L, %L)', tests.id('conv'), 'Oi'), 'P0002', 'conversation_not_found',
  'nor writes in one');
select tests.sign_out();
