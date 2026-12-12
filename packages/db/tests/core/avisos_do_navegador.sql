-- The browser's notices (docs/PLANO.md F4; parity AT-054), with two firms: a person keeps a device as theirs and reads
-- only their own; a line of the bell is owed to their devices, and a client's message to who holds the conversation;
-- nothing is owed to a person with no device; the push service's answer keeps, drops or counts the device; the worker
-- reads what to say and where.
select plan(11);

select tests.two_firms();
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.push_device_save('http://inseguro', repeat('a', 87), repeat('b', 22), null) $$, '22023',
  'device_invalid', 'a device has an https address and keys of the right size');
select is(api.push_device_save('https://push.exemplo.test/a1', repeat('a', 87), repeat('b', 22), 'Firefox'), 1,
  'a person keeps a device as theirs');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is((select count(*)::int from core.push_devices), 0, 'and nobody else reads it');
select tests.sign_out();

-- ---------- What is owed ----------

select private.notify(tests.id('person_a'), tests.id('firm_a'), 'atendimento', 'atendimento.bell_mention', 'teste:1',
  '{"name": "Bruno"}'::jsonb, '/atendimento');
select is((select count(*)::int from ops.jobs where kind = 'msg.push' and key like 'n:%'), 1,
  'a line of the bell is owed to the person''s devices');
select private.notify(tests.id('person_b'), tests.id('firm_b'), 'atendimento', 'atendimento.bell_mention', 'teste:2',
  '{"name": "Bruno"}'::jsonb, '/atendimento');
select is((select count(*)::int from ops.jobs where kind = 'msg.push'), 1, 'nothing to a person with no device');
select results_eq($$ select x ->> 'kind', x ->> 'message_key', x ->> 'href', jsonb_array_length(x -> 'devices')
                     from (select worker.push_target(key) as x from ops.jobs where kind = 'msg.push') t $$,
  $$ values ('notice', 'atendimento.bell_mention', '/atendimento', 1) $$, 'the worker reads what to say and where');

select tests.sign_in(tests.id('person_a'));
select api.whatsapp_connect(null, 'simulator', 'sim-aaaaaaaa', null, '5562900000001', 'Simulador');
select tests.sign_out();
select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object('type', 'message', 'phoneNumberId',
  'sim-aaaaaaaa', 'from', '5562999990001', 'contactName', 'Maria', 'providerMessageId', 'wamid.1', 'kind', 'text',
  'body', 'Oi')));
select is((select count(*)::int from ops.jobs where kind = 'msg.push' and key like 'm:%'), 0,
  'a message in a conversation with OneJur is owed to nobody');
update msg.conversations set holder = 'person', held_by = tests.id('person_a');
select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object('type', 'message', 'phoneNumberId',
  'sim-aaaaaaaa', 'from', '5562999990001', 'providerMessageId', 'wamid.2', 'kind', 'text', 'body', 'Tem novidade?')));
select is((select worker.push_target(key) ->> 'body' from ops.jobs where kind = 'msg.push' and key like 'm:%'),
  'Tem novidade?', 'a client''s message is owed to who holds the conversation');

-- ---------- What the push service answered ----------

select tests.keep('device', (select id from core.push_devices));
select worker.push_settled(tests.id('device'), 'failed');
select is((select failures from core.push_devices), 1, 'a failure is counted');
select worker.push_settled(tests.id('device'), 'ok');
select is((select failures from core.push_devices), 0, 'and cleared when it goes');
select worker.push_settled(tests.id('device'), 'gone');
select is((select count(*)::int from core.push_devices), 0, 'a device the push service no longer knows is dropped');

select * from finish();
